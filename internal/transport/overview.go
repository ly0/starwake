package transport

import (
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"strings"
	"unicode"
	"unicode/utf8"
)

// The client can attach a bounded list of overview preferences to an ordinary
// channel message. Validate the full packet before fan-out. No URLs, arbitrary
// JSON, compressed content or reference to a sender's account is accepted.
func overviewCaption(code string) (string, bool) {
	const prefix = "SWO1."
	if !strings.HasPrefix(code, prefix) || len(code) > 1680 || strings.ContainsAny(code, "\r\n") {
		return "", false
	}
	data, err := base64.RawURLEncoding.Strict().DecodeString(code[len(prefix):])
	if err != nil || len(data) < 4 {
		return "", false
	}
	plans, windows := int(data[0]), int(data[2])
	if plans > 20 || int(data[1]) > plans || windows > plans+7 || plans+windows == 0 || data[3] > 1 {
		return "", false
	}
	data = data[4:]
	names := make(map[string]bool, plans)
	for i := 0; i < plans; i++ {
		if len(data) < 1 {
			return "", false
		}
		size := int(data[0])
		if size == 0 || size > 40 || len(data) < 1+size+13 {
			return "", false
		}
		name := string(data[1 : size+1])
		if !utf8.ValidString(name) || utf8.RuneCountInString(name) > 10 || names[name] || strings.TrimSpace(name) != name {
			return "", false
		}
		for _, r := range name {
			if unicode.In(r, unicode.Cc, unicode.Cf, unicode.Zl, unicode.Zp) {
				return "", false
			}
		}
		names[name] = true
		q := data[size+1:]
		mask := binary.LittleEndian.Uint32(q)
		// The high bits of the sort byte identify bombs and defenders.
		if mask == 0 && (q[10]|q[8])&0xc0 == 0 {
			return "", false
		}
		var used uint32
		var columns byte
		for j, field := range q[4:8] {
			if field == 0 {
				continue
			}
			if field > 21 || int(columns) != j || used&(1<<field) != 0 {
				return "", false
			}
			columns++
			used |= 1 << field
		}
		if columns == 0 || q[8]&0x3f >= 2+columns || q[9]>>5 > 2 || q[9]>>3&3 > 2 || q[10]>>4&3 > 2 || binary.LittleEndian.Uint16(q[11:13]) > 500 {
			return "", false
		}
		data = q[13:]
	}
	var tabs uint32
	for i := 0; i < windows; i++ {
		if len(data) < 5 {
			return "", false
		}
		n := int(data[0])
		if n > plans+7 || len(data) < 5+n || int(data[1]) >= n || data[2] > 15 || data[3] > 6 || data[4] > 3 {
			return "", false
		}
		for _, key := range data[5 : 5+n] {
			if int(key) >= plans+7 || tabs&(1<<key) != 0 {
				return "", false
			}
			tabs |= 1 << key
		}
		data = data[5+n:]
	}
	if len(data) != 0 {
		return "", false
	}
	if windows == 0 {
		return fmt.Sprintf("共享总览 · %d 套方案", plans), true
	}
	return fmt.Sprintf("共享总览 · %d 套方案 · %d 个独立窗口", plans, windows), true
}
