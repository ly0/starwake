#!/bin/bash
# Usage: tools/vmtest/run.sh [players [joins_per_second [hold_seconds [interval_seconds [flight|career|flight-s1|career-s1|flight-s2|career-s2|flight-s3|career-s3]]]]]
set -euo pipefail
cd "$(dirname "$0")/../.."
kernel="${KERNEL:-/Applications/Docker.app/Contents/Resources/linuxkit/kernel}"
[[ -r "$kernel" ]] || { echo "Set KERNEL to a local Linux arm64 Image" >&2; exit 1; }
n=${1:-100000}
rate=${2:-2100}
hold=${3:-60}
interval=${4:-5}
memory=${SERVER_GIB:-5}
[[ $memory =~ ^[4-8]$ ]] || { echo "SERVER_GIB must be 4 to 8" >&2; exit 1; }
workload=${5:-flight}
[[ $workload = flight || $workload = career || $workload = flight-s1 || $workload = career-s1 || $workload = flight-s2 || $workload = career-s2 || $workload = flight-s3 || $workload = career-s3 ]] || { echo "Expected flight or career with optional -s1/-s2/-s3 suffix" >&2; exit 1; }
vcpus=${VCPUS:-16}
[[ $vcpus = 14 || $vcpus = 16 ]] || { echo "Expected 14 or 16 VCPUs" >&2; exit 1; }
for i in "$n" "$rate" "$hold" "$interval"; do
  [[ $i =~ ^[1-9][0-9]*$ ]] || { echo "Expected positive integers" >&2; exit 1; }
done
work=$(mktemp -d "${TMPDIR:-/tmp}/starwake-vm.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/root"/{dev,proc}
export GOOS=linux GOARCH=arm64 CGO_ENABLED=0
go version
sysctl -n machdep.cpu.brand_string
shasum -a 256 "$kernel"
# The LinuxKit kernel bundled here boots a virtio disk but ignores an initramfs.
go build -o "$work/root/init" -tags vmtest ./tools/vmtest
go build -o "$work/root/server" ./cmd/server
go build -o "$work/root/load" ./cmd/load
go build -o "$work/root/vault" ./cmd/vault
mke2fs -q -F -t ext4 -b 4096 -d "$work/root" "$work/root.ext4" 4096M
qemu-system-aarch64 --version
qemu-system-aarch64 -machine virt,highmem=on -accel hvf -cpu host -smp "$vcpus" -m 16384 \
  -nodefaults -no-reboot -nographic -monitor none -serial stdio -nic none \
  -kernel "$kernel" -drive if=none,id=boot,format=raw,file="$work/root.ext4" -device virtio-blk-pci,drive=boot \
  -append "console=ttyAMA0 quiet panic=1 root=/dev/vda rootfstype=ext4 rw init=/init -- $n $rate ${hold}s ${interval}s $workload $memory" \
  </dev/null | tee "$work/log"
grep -q '^VMTEST PASS' "$work/log"
