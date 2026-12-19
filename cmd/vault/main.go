// Command vault verifies a committed Starwake checkpoint. Use -into to
// publish a verified copy in a new directory, for backup or recovery.
package main

import (
	"flag"
	"fmt"
	"log"
	"starwake/internal/transport"
)

func main() {
	source := flag.String("file", "data/pilots.jsonl", "committed checkpoint to verify")
	dest := flag.String("into", "", "optional fresh directory for the verified copy")
	want := flag.Int("expect", 0, "expected pilot count when checking a load test")
	flag.Parse()
	if *want < 0 || (*want > 0 && *dest != "") || flag.NArg() != 0 {
		log.Fatal("unexpected arguments or -expect used with -into")
	}
	v, err := transport.VerifySnapshot(*source, *dest)
	if err != nil {
		log.Fatal(err)
	}
	if *want > 0 && (v.Pilots != *want || !v.Sealed) {
		log.Fatalf("expected %d sealed records, got %d (sealed=%t)", *want, v.Pilots, v.Sealed)
	}
	fmt.Printf("VERIFIED pilots=%d bytes=%d sealed=%t sha256=%s\n", v.Pilots, v.Bytes, v.Sealed, v.SHA256)
	if *dest != "" {
		fmt.Printf("Verified copy in %s\n", *dest)
	}
}
