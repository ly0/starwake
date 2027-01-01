// Bake a short, looping 3D plume. No sprites, photographs or screen-space
// animation. Run from the project root, outside the game:
// c++ -std=c++17 -O3 -ffp-contract=off tools/ship/ventfire.cpp -lz -o /tmp/ventfire
// /tmp/ventfire web/media/ventfire.bin
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <vector>
#include <zlib.h>
#ifdef __APPLE__
#include <dispatch/dispatch.h>
#endif

namespace {
using std::clamp;
using std::vector;

// Solve on a finer grid than the shipped voxels.
constexpr int scale = 2;
constexpr int nx = 56, ny = 96, nz = 36;
constexpr int W = nx * scale, H = ny * scale, D = nz * scale;
constexpr int frames = 120, overlap = 40, settle = 48;
constexpr int rate = 32, substeps = 4 * scale;
constexpr int slice = W * H, count = slice * D;
constexpr float dt = 1.f / (rate * substeps), advance = dt * W;
enum { X, Y, Z, Gas, Soot, fields };
using State = std::array<float, fields>;
using Brick = vector<State>;
Brick grid(count), nextGrid(count), predictor(count);
vector<float> pressure(count), solve(count), divergence(count);

struct Curl {
  float x, y, z, norm;
};
vector<Curl> eddies(count);
float sq(float x) { return x * x; }
float ramp(float x) {
  x = clamp(x, 0.f, 1.f);
  return x * x * (3.f - 2.f * x);
}

// Interior cells only. Empty ghost cells admit fresh air and allow
// the exhaust and the pressure disturbance to leave the domain.
template <typename Work>
void interior(Work work) {
  auto plane = [&](int z) {
    for (int y = 1; y < H - 1; ++y)
      for (int x = 1; x < W - 1; ++x) work(x + y * W + (z + 1) * slice, x, y, z + 1);
  };
#ifdef __APPLE__
  dispatch_apply_f(D - 2, nullptr, &plane,
                   [](void* p, size_t i) { (*static_cast<decltype(plane)*>(p))(int(i)); });
#else
#ifdef _OPENMP
#pragma omp parallel for
#endif
  for (int i = 0; i < D - 2; ++i) plane(i);
#endif
}

struct Samples {
  int p;
  float x, y, z;
  Samples(int i, int a, int b, int c, float step) {
    const auto& u = grid[i];
    x = clamp(a + u[X] * step, 0.f, W - 1.001f);
    y = clamp(b + u[Y] * step, 0.f, H - 1.001f);
    z = clamp(c + u[Z] * step, 0.f, D - 1.001f);
    p = int(x) + W * int(y) + slice * int(z);
    x -= int(x);
    y -= int(y);
    z -= int(z);
  }
  float sample(const Brick& field, int k) const {
    auto row = [&](int j) { return field[j][k] * (1 - x) + field[j + 1][k] * x; };
    auto slab = [&](int j) { return row(j) * (1 - y) + row(j + W) * y; };
    return slab(p) * (1 - z) + slab(p + slice) * z;
  }
};

void transport() {
  // Semi-Lagrangian predictor and bounded MacCormack correction.
  // Unbounded overshoot can ignite fresh air outside a rolled-up sheet.
  interior([](int i, int x, int y, int z) {
    Samples back(i, x, y, z, -advance);
    for (int k = 0; k < fields; ++k) predictor[i][k] = back.sample(grid, k);
  });
  interior([](int i, int x, int y, int z) {
    Samples back(i, x, y, z, -advance), forward(i, x, y, z, advance);
    for (int k = 0; k < fields; ++k) {
      float lo = grid[back.p][k], hi = lo;
      for (int j : {1, W, W + 1, slice, slice + 1, slice + W, slice + W + 1}) {
        float value = grid[back.p + j][k];
        lo = std::min(lo, value);
        hi = std::max(hi, value);
      }
      float undo = forward.sample(predictor, k);
      float correction = (grid[i][k] - undo) * (k < Gas ? .32f : .48f);
      nextGrid[i][k] = clamp(predictor[i][k] + correction, lo, hi);
    }
  });
  grid.swap(nextGrid);
}

void feed(float t) {
  // Three uneven, interacting jets from a split cable trunk. The forcing
  // is periodic, but the shear layers evolve freely above the outlet.
  float a = 6.2831853f * t * rate / frames;
  interior([=](int i, int x, int y, int z) {
    auto& u = grid[i];
    float fuel = u[Gas];
    u[X] *= 1.f - 3.21f * dt;
    u[Z] *= 1.f - 3.21f * dt;
    u[Y] = u[Y] * (1.f - 1.16f * dt) + dt * (18.2f * fuel + 3.1f * u[Soot]);
    u[Gas] = std::max(0.f, fuel - dt * (1.48f * fuel + .78f));
    u[Soot] = clamp(u[Soot] + dt * (3.2f * fuel - 1.73f * u[Soot] - .026f), 0.f, 1.f);
    if (y > 6 * scale) return;
    float s = (x + .5f) / W - .5f, r = (z + .5f - D * .5f) / W;
    if (std::abs(s) > .3f || std::abs(r) > .16f) return;
    for (int j = 0; j < 3; ++j) {
      float b = 2.43f * j;
      float dx = s - .146f * (j - 1) - .022f * std::sin(9 * a + b);
      float dz = r - .023f * std::cos(4 * a + b) - .013f * std::sin(26 * a + 44 * s);
      float surge = .46f + .41f * std::cos(3 * a + .28f) + .31f * std::sin(8 * a + b);
      float flow = (j == 1 ? .367f
                    : j    ? .163f
                           : .233f) +
                   .49f * surge + .29f * std::sin(7 * a + b) + .17f * std::cos(16 * a - 3 * b) +
                   .09f * std::sin(39 * a + b) + .07f * std::cos(58 * a + 25 * s + 65 * r);
      float envelope =
          1.f - sq(dx / (j == 1 ? .092f : .073f)) - sq(dz / .046f) - sq((y / float(scale) - 1.f) / 6.f);
      float feed = ramp(envelope * 1.37f) * clamp(flow, 0.f, 1.f);
      u[Gas] = std::max(u[Gas], std::sqrt(feed));
      u[Soot] = std::max(u[Soot], feed * .23f);
      u[X] += feed * (.79f * std::sin(14 * a + b + 29 * r) + .23f * std::cos(4 * a) - u[X]);
      u[Z] += feed * (.52f * std::sin(19 * a + 43 * s + b) - u[Z]);
      u[Y] += feed * (1.31f + flow * 2.34f - u[Y]);
    }
  });
}

void confine() {
  // Restore rotation lost to interpolation on the coarse grid.
  interior([](int i, int, int, int) {
    auto d = [&](int axis, int k) { return .5f * (grid[i + axis][k] - grid[i - axis][k]); };
    float a = d(W, Z) - d(slice, Y), b = d(slice, X) - d(1, Z), c = d(1, Y) - d(W, X);
    eddies[i] = {a, b, c, std::sqrt(a * a + b * b + c * c)};
  });
  interior([](int i, int, int, int) {
    auto d = [&](int axis) { return eddies[i + axis].norm - eddies[i - axis].norm; };
    float a = d(1), b = d(W), c = d(slice);
    float h = 20.1f * dt / std::sqrt(a * a + b * b + c * c + 1e-7f);
    auto& u = grid[i];
    Curl w = eddies[i];
    u[X] += h * (b * w.z - c * w.y);
    u[Y] += h * (c * w.x - a * w.z);
    u[Z] += h * (a * w.y - b * w.x);
  });
}

void project() {
  // Pressure projection with a small expansion term for the burning gas.
  interior([](int i, int, int, int) {
    divergence[i] = .5f * (grid[i + 1][X] - grid[i - 1][X] + grid[i + W][Y] - grid[i - W][Y] +
                           grid[i + slice][Z] - grid[i - slice][Z]) -
                    .027f * grid[i][Gas] / scale;
  });
  for (int step = 0; step < 18; ++step) {
    interior([](int i, int, int, int) {
      solve[i] = (pressure[i + 1] + pressure[i - 1] + pressure[i + W] + pressure[i - W] +
                  pressure[i + slice] + pressure[i - slice] - divergence[i]) *
                 (1.f / 6.f);
    });
    pressure.swap(solve);
  }
  interior([](int i, int, int, int) {
    for (int k = 0; k < 3; ++k) {
      int offset = k == 0 ? 1 : k == 1 ? W : slice;
      float dv = .5f * (pressure[i + offset] - pressure[i - offset]);
      grid[i][k] = clamp(grid[i][k] - dv, -5.5f, 5.5f);
    }
  });
}

constexpr int columns = 5, rows = 3;
constexpr int width = columns * nx, height = rows * ny;
vector<uint8_t> volume(nx * ny * nz * frames * 2);

void capture(int frame) {
  if (frame < 0) return;
  int tile = frame % frames;
  int origin = tile % columns * nx + tile / columns % rows * ny * width +
               tile / (columns * rows) * nz * width * height;
  interior([=](int i, int x, int y, int z) {
    if (x % scale || y % scale || z % scale) return;
    x /= scale;
    y /= scale;
    z /= scale;
    if (x == nx - 1 || y == ny - 1 || z == nz - 1) return;
    int loc = 2 * (origin + x + width * (y + height * z));
    float gas = 0, soot = 0;
    for (int c = 0; c < scale; ++c)
      for (int b = 0; b < scale; ++b)
        for (int a = 0; a < scale; ++a) {
          const auto& v = grid[i + c * slice + b * W + a];
          gas += v[Gas];
          soot += v[Soot];
        }
    constexpr float factor = 1.f / (scale * scale * scale);
    gas *= factor;
    soot *= factor;
    // Advect the loop transition upwards with the exhaust. The inlet
    // is already on the next cycle while the top is finishing the last.
    float weight = frame < frames ? 1.f : 1.f - ramp((frame - frames - y * .227f) / 17.f);
    auto quantise = [&](int k, float value) {
      float prev = volume[loc + k];
      volume[loc + k] = uint8_t(std::round(prev + (clamp(value, 0.f, 1.f) * 255 - prev) * weight));
    };
    quantise(0, gas);
    quantise(1, std::max(0.f, soot - .044f) * 1.84f);
  });
}
}  // namespace

int main(int argc, char** argv) {
  if (argc != 2) return 1;
  for (int frame = -settle; frame < frames + overlap; ++frame) {
    for (int step = 0; step < substeps; ++step) {
      transport();
      feed(float(frame) / rate + step * dt);
      confine();
      project();
    }
    capture(frame);
    if (frame % 20 == 0) std::cout << "frame " << frame << std::endl;
  }
  uLongf n = compressBound(volume.size());
  vector<uint8_t> encoded(n);
  if (compress2(encoded.data(), &n, volume.data(), volume.size(), 9) != Z_OK) return 2;
  std::ofstream out(argv[1], std::ios::binary);
  out.write("SWVF", 4);
  const uint8_t layout[] = {1, nx, ny, nz, columns, rows, frames, rate};
  out.write(reinterpret_cast<const char*>(layout), sizeof(layout));
  out.write(reinterpret_cast<const char*>(encoded.data()), n);
  out.close();
  if (!out) return 3;
  std::cout << "burn volume " << volume.size() << " bytes, packed " << n << std::endl;
}
