//go:build linux && arm64 && vmtest

// PID 1 for the temporary network-isolated QEMU test VM only.
package main

import (
	"bufio"
	"context"
	"encoding/binary"
	"fmt"
	"net"
	"os"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

func main() {
	if os.Getpid() != 1 || os.Args[0] != "/init" {
		panic("run this with tools/vmtest/run.sh")
	}
	// Accommodate kernels that don't populate /dev from a built-in initramfs.
	if _, err := os.Stat("/dev/console"); err != nil {
		_ = syscall.Mount("devtmpfs", "/dev", "devtmpfs", 0, "")
		_ = syscall.Mknod("/dev/console", syscall.S_IFCHR|0600, 5<<8|1)
	}
	if out, err := os.OpenFile("/dev/console", os.O_RDWR, 0); err == nil {
		os.Stdout = out
		os.Stderr = out
	}
	if err := exercise(); err != nil {
		fmt.Printf("VMTEST FAILED %v\n", err)
	} else {
		fmt.Println("VMTEST PASS")
	}
	_ = syscall.Reboot(syscall.LINUX_REBOOT_CMD_POWER_OFF)
}

func loopback() error {
	// Linux assigns 127.0.0.1 when lo is brought up. The guest has no physical NIC.
	fd, err := syscall.Socket(syscall.AF_INET, syscall.SOCK_DGRAM, 0)
	if err != nil {
		return err
	}
	defer syscall.Close(fd)
	var request [40]byte // struct ifreq, Linux ARM64
	copy(request[:], "lo")
	binary.NativeEndian.PutUint16(request[syscall.IFNAMSIZ:], syscall.IFF_UP)
	_, _, e := syscall.Syscall(syscall.SYS_IOCTL, uintptr(fd), syscall.SIOCSIFFLAGS, uintptr(unsafe.Pointer(&request[0])))
	if e != 0 {
		return e
	}
	return nil
}

func read(path string) string {
	b, _ := os.ReadFile(path)
	return strings.TrimSpace(string(b))
}

func field(path, name string) string {
	for _, line := range strings.Split(read(path), "\n") {
		if strings.HasPrefix(line, name+":") {
			return strings.TrimSpace(strings.TrimPrefix(line, name+":"))
		}
	}
	return "?"
}

func memory(pid int) string {
	return field(fmt.Sprintf("/proc/%d/status", pid), "VmHWM")
}

func established() string {
	idx := -1
	for _, line := range strings.Split(read("/proc/net/snmp"), "\n") {
		if !strings.HasPrefix(line, "Tcp:") {
			continue
		}
		values := strings.Fields(line)
		if idx >= 0 && idx < len(values) {
			return values[idx]
		}
		for i, n := range values {
			if n == "CurrEstab" {
				idx = i
			}
		}
	}
	return "?"
}

func exercise() error {
	if len(os.Args) != 7 {
		return fmt.Errorf("expected n rate hold interval workload memory, got %v", os.Args)
	}
	n, err := strconv.Atoi(os.Args[1])
	if err != nil {
		return err
	}
	if err := syscall.Mount("proc", "/proc", "proc", 0, ""); err != nil {
		return err
	}
	if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &syscall.Rlimit{Cur: 131072, Max: 131072}); err != nil {
		return err
	}
	if err := loopback(); err != nil {
		return err
	}
	fmt.Printf("linux=%s vcpu=%d ram=%s n=%d rate=%s hold=%s interval=%s\n", read("/proc/sys/kernel/osrelease"), runtime.NumCPU(), field("/proc/meminfo", "MemTotal"), n, os.Args[2], os.Args[3], os.Args[4])
	var ports, addrs []string
	for port := 18788; port <= 18803; port++ {
		ports = append(ports, strconv.Itoa(port))
		addrs = append(addrs, "127.0.0.1:"+strconv.Itoa(port))
	}
	hold, err := time.ParseDuration(os.Args[3])
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute+hold)
	defer cancel()
	srv := exec.CommandContext(ctx, "/server", "-data", "/data", "-addr", strings.Join(addrs, ","))
	srv.Stdout, srv.Stderr = os.Stdout, os.Stderr
	// The load process uses six scheduler threads. Neither process is CPU-pinned.
	srv.Env = []string{"GOMAXPROCS=" + strconv.Itoa(runtime.NumCPU()-6), "GOMEMLIMIT=" + os.Args[6] + "GiB"}
	fmt.Printf("server %v\n", srv.Env)
	if err := srv.Start(); err != nil {
		return err
	}
	for i := 0; ; i++ {
		conn, err := net.DialTimeout("tcp", addrs[len(addrs)-1], time.Second)
		if err == nil {
			conn.Close()
			break
		}
		if i >= 50 {
			return err
		}
		time.Sleep(100 * time.Millisecond)
	}
	load := exec.CommandContext(ctx, "/load", "-ports", strings.Join(ports, ","), "-n", os.Args[1], "-rate", os.Args[2], "-hold", os.Args[3], "-interval", os.Args[4], "-workload", os.Args[5])
	load.Stdout, load.Stderr = os.Stdout, os.Stderr
	load.Env = []string{"GOMAXPROCS=6", "GOMEMLIMIT=4GiB"}
	if err := load.Start(); err != nil {
		return err
	}
	done := make(chan error, 1)
	go func() { done <- load.Wait() }()
	timer := time.NewTicker(5 * time.Second)
	defer timer.Stop()
	for {
		select {
		case <-timer.C:
			fmt.Printf("TCP endpoints in ESTABLISHED=%s, peak RSS server=%s load=%s, free+reclaimable=%s\n", established(), memory(srv.Process.Pid), memory(load.Process.Pid), field("/proc/meminfo", "MemAvailable"))
		case err := <-done:
			_ = srv.Process.Signal(os.Interrupt)
			if e := srv.Wait(); e != nil {
				return fmt.Errorf("server exited: %w", e)
			}
			if err != nil {
				return fmt.Errorf("load exited: %w", err)
			}
			f, err := os.Open("/data/pilots.jsonl")
			if err != nil {
				return err
			}
			defer f.Close()
			lines := bufio.NewScanner(f)
			lines.Buffer(make([]byte, 65536), 512<<20)
			recorded := 0
			for lines.Scan() {
				recorded++
			}
			if err := lines.Err(); err != nil {
				return err
			}
			fmt.Printf("profile count after server shutdown=%d\n", recorded)
			if recorded != n {
				return fmt.Errorf("expected %d profiles", n)
			}
			verify := exec.CommandContext(ctx, "/vault", "-file", "/data/pilots.jsonl", "-expect", os.Args[1])
			verify.Stdout, verify.Stderr = os.Stdout, os.Stderr
			if err := verify.Run(); err != nil {
				return fmt.Errorf("reload: %w", err)
			}
			return nil
		}
	}
}
