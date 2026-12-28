// Offline light transport for the flat-shaded castings from castings.py.
// c++ -O3 -std=c++17 -pthread tools/ship/lightwell.cpp $(pkg-config --cflags --libs libwebp) -o lightwell
// ./lightwell web/media/castings.bin clevis web/media/pinlight.bin 256 footing.raw web/media/footing.bin
// ./lightwell web/media/linings.bin bookend web/media/baylight.bin 256 outfit.raw web/media/dockgear.bin
// The last two paths add the optional short-range hardware from footing.py or outfit.py.
// Omitting both gives a bare casting and its original UVs.
// Positions, normals and lamp apertures come from the shipped triangles.
// One atlas can be shared by every mounting and every lighting condition.
#include <webp/encode.h>

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <iostream>
#include <iterator>
#include <numeric>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

namespace {
using namespace std;
using Pixel = array<uint8_t, 4>;
const float pi = 3.14159265f;
const int guard = 2;
constexpr int side = 2048;
void require(bool test) {
  if (!test) throw runtime_error("Invalid casting or light atlas");
}
struct Vec {
  float x = 0, y = 0, z = 0;
  float operator[](int k) const { return k == 0 ? x : k == 1 ? y : z; }
  Vec operator+(Vec b) const { return {x + b.x, y + b.y, z + b.z}; }
  Vec operator-(Vec b) const { return {x - b.x, y - b.y, z - b.z}; }
  Vec operator*(float k) const { return {x * k, y * k, z * k}; }
};
float dot(Vec a, Vec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
Vec cross(Vec a, Vec b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
float norm(Vec a) { return sqrtf(dot(a, a)); }
Vec unit(Vec a) { return a * (1 / max(.000001f, norm(a))); }
Vec tangent(Vec n) { return unit(cross(n, fabsf(n.y) < .86f ? Vec{0, 1, 0} : Vec{1, 0, 0})); }

struct Vertex {
  Vec p, n;
  int lamp = 0;
  float u = 0, v = 0;
};
struct Face {
  array<int, 3> ix;
  Vec a, b, c, mid;
};
vector<Vertex> vertices;
vector<Face> faces;

template <class T>
T read(const uint8_t* a) {
  T v;
  memcpy(&v, a, sizeof v);
  return v;
}
uint32_t signature = 2166136261u;
vector<uint8_t> load(const char* file, const char* part, bool receiver, bool bay = false) {
  const int base = int(vertices.size());
  ifstream input(file, ios::binary);
  vector<uint8_t> bytes((istreambuf_iterator<char>(input)), {});
  require(bytes.size() >= 8 && !memcmp(bytes.data(), "SWCP\1\0", 6));
  size_t offset = 8;
  for (int k = 0; k < read<uint16_t>(&bytes[6]); k++) {
    require(offset + 36 <= bytes.size());
    auto a = &bytes[offset];
    int n = read<uint32_t>(a + 16), ni = read<uint32_t>(a + 20);
    require(n > 0 && n < 65536 && ni > 0 && ni < 2000000 && !(ni % 3));
    offset += 36 + 16 * n + ni * 2;
    require(offset <= bytes.size());
    if (strncmp((const char*)a, part, 16)) continue;
    if (receiver)
      for (auto p = a; p != bytes.data() + offset; p++) signature = (signature ^ *p) * 16777619u;
    Vec scale = {read<float>(a + 24) / 32760, read<float>(a + 28) / 32760, read<float>(a + 32) / 32760};
    a += 36;
    for (int i = 0; i < n; i++, a += 16) {
      Vec p = {scale.x * read<int16_t>(a), scale.y * read<int16_t>(a + 2), scale.z * read<int16_t>(a + 4)};
      Vec normal = {float(int8_t(a[6])), float(int8_t(a[7])), float(int8_t(a[8]))};
      int lamp = a[13] < 2 ? 0 : a[13] == 3 ? 3 : a[11] > a[9] ? 1 : 2;
      // Separate the amber position lights and preserve white work lights.
      if (bay && lamp == 2 && a[9] * 10 > 14 * a[10]) lamp = 3;
      vertices.push_back({p, unit(normal), lamp});
    }
    for (int i = 0; i < ni; i += 3, a += 6) {
      int x = read<uint16_t>(a), y = read<uint16_t>(a + 2), z = read<uint16_t>(a + 4);
      require(x < n && y < n && z < n);
      x += base;
      y += base;
      z += base;
      auto p = vertices[x].p, q = vertices[y].p, r = vertices[z].p;
      faces.push_back({{x, y, z}, p, q - p, r - p, (p + q + r) * (1.f / 3)});
    }
    return bytes;
  }
  throw runtime_error("Casting not found");
}

// A read-only hierarchy shared by all the tile workers.
struct Box {
  Vec lo = {1e6f, 1e6f, 1e6f}, hi = {-1e6f, -1e6f, -1e6f};
  int first = 0, count = 0, left = 0, right = 0;
  void add(Vec p) {
    lo = {min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)};
    hi = {max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)};
  }
};
vector<Box> tree;
vector<int> order;
int build(int first, int end) {
  Box box;
  for (int i = first; i < end; i++)
    for (int j : faces[order[i]].ix) box.add(vertices[j].p);
  if (end - first <= 5) {
    box.first = first;
    box.count = end - first;
  } else {
    auto s = box.hi - box.lo;
    int axis = s.x > s.y ? 0 : 1;
    if (s.z > s[axis]) axis = 2;
    int mid = (first + end) / 2;
    nth_element(order.begin() + first, order.begin() + mid, order.begin() + end,
                [axis](int a, int b) { return faces[a].mid[axis] < faces[b].mid[axis]; });
    box.left = build(first, mid);
    box.right = build(mid, end);
  }
  tree.push_back(box);
  return int(tree.size()) - 1;
}
float inverse(float x) { return fabsf(x) < 1e-12f ? copysignf(1.e12f, x) : 1.f / x; }
template <bool shadow = false>
float ray(Vec p, Vec d, float distance) {
  const Vec inv = {inverse(d.x), inverse(d.y), inverse(d.z)};
  int stack[40], count = 1;
  stack[0] = int(tree.size()) - 1;
  while (count) {
    auto& box = tree[stack[--count]];
    float front = 0, back = distance;
    for (int j = 0; j < 3; j++) {
      float a = (box.lo[j] - p[j]) * inv[j], b = (box.hi[j] - p[j]) * inv[j];
      front = max(front, min(a, b));
      back = min(back, max(a, b));
    }
    if (front > back) continue;
    if (!box.count) {
      stack[count++] = box.left;
      stack[count++] = box.right;
      continue;
    }
    for (int j = 0; j < box.count; j++) {
      const auto& f = faces[order[j + box.first]];
      auto h = cross(d, f.c);
      float det = dot(f.b, h);
      if (fabsf(det) < 1e-9f) continue;
      auto s = p - f.a;
      float u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      auto q = cross(s, f.b);
      float v = dot(d, q) / det;
      if (v < 0 || v + u > 1) continue;
      float t = dot(f.c, q) / det;
      if (t > .0005f && t < distance) {
        // Lamp visibility is binary. Only the hemispherical falloff
        // needs the distance to the nearest blocker.
        if constexpr (shadow) return t;
        distance = t;
      }
    }
  }
  return distance;
}

// The exporter splits a vertex at every change of face normal or finish.
// A connected patch therefore has an isometric projection. Preserve those
// exact vertex indices. No seam vertices or extra draw calls at runtime.
struct Patch {
  vector<int> tris;
  Vec n, u, v;
  int x = 0, y = 0, w = 0, h = 0;
  float u0 = 0, v0 = 0, du = 0, dv = 0, density = 0;
  void flatten(bool bay) {
    auto& f = faces[tris.front()];
    n = vertices[f.ix[0]].n;
    float best = 1e20f, front = -1000;
    const auto a = tangent(n);
    for (int i = 0; i < 16; i++) {
      float theta = i * pi / 32;
      Vec U = a * cosf(theta) + cross(n, a) * sinf(theta), V = cross(n, U);
      float l = 1e6f, r = -1e6f, b = 1e6f, t = -1e6f;
      for (int j : tris)
        for (int k : faces[j].ix) {
          auto& p = vertices[k];
          require(dot(n, p.n) > .999f);
          float s = dot(p.p, U), q = dot(p.p, V);
          l = min(l, s);
          r = max(r, s);
          b = min(b, q);
          t = max(t, q);
          front = max(front, p.p.z);
        }
      float area = (r - l + .1f) * (t - b + .1f);
      if (area < best) {
        best = area;
        u = U;
        v = V;
        u0 = l;
        v0 = b;
        du = r - l;
        dv = t - b;
      }
    }
    if (dv > du) {
      swap(u, v);
      swap(u0, v0);
      swap(du, dv);
    }
    // Spend the texels on the outward surfaces of the casting.
    // Full revolutions have empty centres. Use the dense charts
    // for the smaller covers, hardware and inspection decks first.
    density = front < 13 ? .21f : n.z < -.52f ? .36f : dv > 55 ? .48f : 1.f;
    if (bay) {
      // The loading floor and the vehicle bodies sit under the canopy.
      // Spend the atlas on the receivers seen by a visitor at the sill.
      Vec centre{};
      for (int j : tris) centre = centre + faces[j].mid;
      centre = centre * (1.f / tris.size());
      bool apron = centre.x > 19 && centre.y > -15 && centre.y < 4 && centre.z < -136 && centre.z > -250;
      bool dolly = apron && centre.x > 46 && centre.x < 56 && centre.y < -5 && du < 18;
      density = dolly ? 2.41f : apron ? 1.04f : centre.x > 32 && du < 123 ? .69f : .157f;
    }
  }
};
vector<Patch> patches;
void unwrap(bool bay) {
  vector<int> group(vertices.size());
  iota(group.begin(), group.end(), 0);
  auto root = [&](int a) {
    while (a != group[a]) {
      group[a] = group[group[a]];
      a = group[a];
    }
    return a;
  };
  for (auto& f : faces)
    for (int k = 1; k < 3; k++) group[root(f.ix[k])] = root(f.ix[0]);
  vector<int> chart(vertices.size(), -1);
  for (int i = 0; i < int(faces.size()); i++) {
    int a = root(faces[i].ix[0]);
    if (chart[a] < 0) {
      chart[a] = int(patches.size());
      patches.emplace_back();
    }
    patches[chart[a]].tris.push_back(i);
  }
  for (auto& patch : patches) patch.flatten(bay);
}
bool pack(float scale) {
  for (auto& patch : patches) {
    auto span = [&](float r) { return 1 + 2 * guard + max(1, int(ceilf(scale * r * patch.density))); };
    patch.w = span(patch.du);
    patch.h = span(patch.dv);
  }
  stable_sort(patches.begin(), patches.end(), [](const Patch& a, const Patch& b) {
    if (a.h != b.h) return a.h > b.h;
    return a.w > b.w;
  });
  int x = 0, y = 0, row = 0;
  for (auto& p : patches) {
    if (p.w > side) return false;
    if (x + p.w > side) {
      x = 0;
      y += row;
      row = 0;
    }
    if (y + p.h > side) return false;
    p.x = x;
    p.y = y;
    x += p.w;
    row = max(row, p.h);
  }
  for (auto& p : patches)
    for (auto j : p.tris)
      for (int k : faces[j].ix) {
        auto& point = vertices[k];
        auto U = [&](float t, int span, float size) {
          return guard + .5f + (span - 1 - 2 * guard) * clamp(t / max(1.e-5f, size), 0.f, 1.f);
        };
        point.u = p.x + U(dot(point.p, p.u) - p.u0, p.w, p.du);
        point.v = p.y + U(dot(point.p, p.v) - p.v0, p.h, p.dv);
      }
  return true;
}

struct Lamp {
  Vec center, normal;
  int channel;
  float area;
  array<Vec, 4> samples;
};
vector<Lamp> lamps;
vector<Vec> sky;
// A ceiling panel can extend across two or three lorries. Subdivide
// the large emitters once before sampling so the outline of the hook
// casts a soft shadow across both lanes of the loading apron.
void aperture(Vec a, Vec b, Vec c, Vec mid, Vec n, int channel, float area) {
  lamps.push_back({mid, n, channel, area, {mid, (mid + a) * .5f, (mid + a + b) * .5f, (mid + a + c) * .5f}});
}
void sources(int samples, bool bay) {
  for (const auto& f : faces) {
    auto a = vertices[f.ix[0]];
    if (!a.lamp) continue;
    float area = norm(cross(f.b, f.c)) * .5f;
    if (area < 1e-4f) continue;
    if (bay && area > 7.f) {
      auto b = f.b * .5f, c = f.c * .5f;
      auto d = (b + c) * (1.f / 3);
      for (const auto& origin : {f.a, f.a + b, f.a + c})
        aperture(origin, b, c, origin + d, a.n, a.lamp, area * .25f);
      aperture(f.a + b + c, b * -1, c * -1, f.mid, a.n, a.lamp, area * .25f);
    } else {
      aperture(f.a, f.b, f.c, f.mid, a.n, a.lamp, area);
    }
  }
  for (int k = 0; k < samples; k++) {
    float u = (k + .5f) / samples, t = k * 2.39996323f;
    sky.push_back({sqrtf(u) * cosf(t), sqrtf(u) * sinf(t), sqrtf(1 - u)});
  }
}

using Radiance = array<float, 4>;
Radiance trace(Vec p, const Patch& patch, const vector<int>& nearby) {
  const auto n = patch.n;
  p = p + n * .014f;
  Radiance r{};
  for (auto sample : sky) {
    auto d = patch.u * sample.x + patch.v * sample.y + n * sample.z;
    float t = ray(p, d, 16.f);
    float a = 1 - t / 16.f;
    r[0] += 1 - a * a;
  }
  r[0] /= sky.size();
  for (int i : nearby) {
    const auto& lamp = lamps[i];
    Vec dir = lamp.center - p;
    if (dot(dir, n) < -.04f || dot(dir, lamp.normal) > .0f) continue;
    for (auto v : lamp.samples) {
      auto d = v - p;
      float d2 = dot(d, d);
      if (d2 < .00001f || d2 > 1024.f) continue;
      float len = sqrtf(d2);
      d = d * (1 / len);
      float weight = dot(d, n) * max(0.f, -dot(d, lamp.normal));
      if (weight <= 0) continue;
      float limit = len - .013f;
      if (ray<true>(p, d, limit) < limit) continue;
      float edge = 1 - d2 / 1024.f;
      r[lamp.channel] += weight * edge * edge * lamp.area / (4 * pi * d2 + lamp.area);
    }
  }
  return r;
}

// Every task writes a disjoint chart or a contiguous block of receivers.
// Accumulate each sample in a fixed order independent of thread count.
template <class F>
void parallel(size_t count, F work) {
  atomic<size_t> next{0};
  vector<thread> workers;
  for (unsigned i = 0; i < clamp(thread::hardware_concurrency(), 1u, 16u); i++)
    workers.emplace_back([&] {
      while (true) {
        auto j = next.fetch_add(1, memory_order_relaxed);
        if (j >= count) break;
        work(j);
      }
    });
  for (auto& worker : workers) worker.join();
}

vector<Pixel> pixels(side* side);
// Rasterise the receiver. Clamp outside samples to the closest triangle
// in the chart before filtering. Its neighbours can be on a different
// side of the machine, including on the coarser mip levels.
void bake(const Patch& p, bool large) {
  struct Point {
    float distance = 1e30f;
    Vec pos;
  };
  const int width = p.w - 2 * guard, height = p.h - 2 * guard;
  vector<Point> table(width * height);
  Vec center{};
  for (int i : p.tris) {
    auto& f = faces[i];
    center = center + f.mid;
    auto uv = [&](int j) {
      const auto& v = vertices[j];
      return Vec{v.u - p.x - guard - .5f, v.v - p.y - guard - .5f, 0};
    };
    auto a = uv(f.ix[0]), b = uv(f.ix[1]), c = uv(f.ix[2]);
    float area = cross(b - a, c - a).z;
    if (fabsf(area) < 1e-7f) continue;
    auto u = b - a, v = c - a;
    for (int y = 0; y < height; y++)
      for (int x = 0; x < width; x++) {
        auto& sample = table[y * width + x];
        if (sample.distance == 0) continue;
        Vec point = {float(x), float(y), 0};
        Vec d = point - a;
        float s = cross(d, v).z / area, t = cross(u, d).z / area;
        if (s >= 0 && t >= 0 && s + t <= 1)
          sample = {0, f.a + f.b * s + f.c * t};
        else {
          auto edge = [&](Vec a, Vec b, Vec pa, Vec pb) {
            Vec h = b - a, q = point - a;
            float mix = clamp(dot(h, q) / max(1e-12f, dot(h, h)), 0.f, 1.f);
            auto gap = q - h * mix;
            float d2 = dot(gap, gap);
            if (d2 < sample.distance) sample = {d2, pa + (pb - pa) * mix};
          };
          edge(a, b, f.a, f.a + f.b);
          edge(a, c, f.a, f.a + f.c);
          edge(b, c, f.a + f.b, f.a + f.c);
        }
      }
  }
  center = center * (1.f / p.tris.size());
  float limit = 35 + sqrtf(p.du * p.du + p.dv * p.dv);
  vector<int> nearby;
  for (int i = 0; i < int(lamps.size()); i++)
    if (norm(center - lamps[i].center) < limit) nearby.push_back(i);
  vector<Radiance> field(width * height);
  auto row = [&](int y) {
    for (int i = y * width; i < (y + 1) * width; i++)
      field[i] = trace(table[i].distance < 1e20f ? table[i].pos : center, p, nearby);
  };
  if (large)
    parallel(height, row);
  else
    for (int y = 0; y < height; y++) row(y);
  // Stay inside the patch. Keep the broad soft penumbra while removing
  // single-sample sparkles at the feet of a handrail.
  for (int y = 0; y < p.h; y++)
    for (int x = 0; x < p.w; x++) {
      int u = clamp(x - guard, 0, width - 1), v = clamp(y - guard, 0, height - 1);
      Radiance light{};
      for (int i = -1; i <= 1; i++)
        for (int j = -1; j <= 1; j++) {
          auto& l = field[clamp(v + j, 0, height - 1) * width + clamp(u + i, 0, width - 1)];
          float weight = (i == 0 ? .75f : .125f) * (j == 0 ? .75f : .125f);
          for (int k = 0; k < 4; k++) light[k] += weight * l[k];
        }
      auto& rgba = pixels[(y + p.y) * side + x + p.x];
      rgba[0] = uint8_t(roundf(255 * clamp(light[0], 0.f, 1.f)));
      for (int k = 1; k < 4; k++) {
        float irradiance = sqrtf(clamp(light[k], 0.f, 1.f));
        // Keep alpha nonzero even when this patch has no process lamps.
        rgba[k] = uint8_t(1 + roundf(254 * irradiance));
      }
    }
}

// Most of a clevis is flat and can use broad light-map charts. A
// centimetre-wide flange or the sides of a bolt would mostly be padding.
// Bake these triangles at their own vertices instead. Both are lit by
// the same lamps and share the same occluders, including the parent part.
void saveRail(const char* path, const vector<uint8_t>& bytes, size_t first) {
  vector<Pixel> values(vertices.size() - first);
  constexpr size_t strip = 64;
  parallel((values.size() + strip - 1) / strip, [&](size_t block) {
    vector<int> nearby;
    Patch basis;
    for (size_t j = first + block * strip; j < min(vertices.size(), first + (block + 1) * strip); j++) {
      const auto& v = vertices[j];
      basis.n = v.n;
      basis.u = tangent(basis.n);
      basis.v = cross(basis.n, basis.u);
      nearby.clear();
      for (int i = 0; i < int(lamps.size()); i++)
        if (norm(v.p - lamps[i].center) < 35) nearby.push_back(i);
      auto light = trace(v.p, basis, nearby);
      auto& dst = values[j - first];
      dst[0] = uint8_t(roundf(255 * clamp(light[0], 0.f, 1.f)));
      for (int k = 1; k < 4; k++) dst[k] = uint8_t(1 + roundf(254 * sqrtf(clamp(light[k], 0.f, 1.f))));
    }
  });
  ofstream out(path, ios::binary);
  auto put = [&](uint32_t number) { out.write((const char*)&number, 4); };
  out.write("SWFT", 4);
  put(1);
  put(signature);
  put(uint32_t(bytes.size()));
  out.write((const char*)bytes.data(), bytes.size());
  for (auto& rgba : values) out.write((const char*)rgba.data(), 4);
  out.flush();
  require(bool(out));
  cout << out.tellp() << " bytes of fittings, " << values.size() << " lit vertices" << endl;
}

void save(const char* path, size_t count) {
  uint8_t* encoded = nullptr;
  size_t bytes = WebPEncodeLosslessRGBA(pixels[0].data(), side, side, side * 4, &encoded);
  require(bytes > 0);
  ofstream out(path, ios::binary);
  auto put = [&](uint32_t number) { out.write((const char*)&number, 4); };
  out.write("SWLW", 4);
  put(1);
  put(signature);
  put(uint32_t(count));
  put(side);
  for (size_t i = 0; i < count; i++) {
    const auto& v = vertices[i];
    auto uv = [](float q) { return uint32_t(roundf(q * (65535.f / side))); };
    put(uv(v.u) | (uv(v.v) << 16));
  }
  out.write((const char*)encoded, bytes);
  WebPFree(encoded);
  require(bool(out));
  out.flush();
  require(bool(out));
  cout << out.tellp() << " bytes, " << lamps.size() << " light triangles, signature " << signature << endl;
}
}  // namespace

int main(int argc, char** argv) {
  require(argc == 4 || argc == 5 || argc == 7);
  uint16_t tag = 1;
  require(*reinterpret_cast<uint8_t*>(&tag) == 1);
  // The two bay meshes occupy one frame and receive from one another.
  // Hash the UV receivers together in the same order as the runtime.
  const bool bay = !strcmp(argv[2], "bookend");
  load(argv[1], argv[2], true, bay);
  if (bay) load(argv[1], "workshop", true, true);
  const size_t count = vertices.size();
  unwrap(bay);
  float density = 15;
  while (!pack(density)) {
    density -= .125f;
    require(density > 0);
  }
  vector<uint8_t> rail;
  if (argc == 7) rail = load(argv[5], bay ? "dockgear" : "footing", false, bay);
  order.resize(faces.size());
  iota(order.begin(), order.end(), 0);
  build(0, int(order.size()));
  const int samples = argc >= 5 ? stoi(argv[4]) : 256;
  require(samples > 0 && samples <= 4096);
  sources(samples, bay);
  cout << vertices.size() << " vertices, " << patches.size() << " charts at " << density << " px/m, "
       << samples << " rays" << endl;
  // Distribute long, unbroken surfaces (especially the floor beneath
  // the crane) by scanline. Fan out the small pieces by chart instead.
  auto large = [](const Patch& p) { return p.w * p.h > 8192; };
  for (auto& p : patches)
    if (large(p)) bake(p, true);
  parallel(patches.size(), [&](size_t j) {
    if (!large(patches[j])) bake(patches[j], false);
  });
  save(argv[3], count);
  if (!rail.empty()) saveRail(argv[6], rail, count);
}
