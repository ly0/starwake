#!/bin/bash
# Build portable archives with the local game assets. No player data is included.
set -euo pipefail
export COPYFILE_DISABLE=1
if [[ $# -gt 1 || ( $# -eq 1 && "${1:-}" != "--play" && "${1:-}" != "--lite" ) ]]; then
  echo "usage: $0 [--play | --lite]" >&2
  exit 2
fi
edition=${1:-full}
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p dist
go mod download github.com/gorilla/websocket
license="$(go list -m -f '{{.Dir}}' github.com/gorilla/websocket)/LICENSE"
# Full distribution also includes the historical video library.
copy_library() {
  local out="$1"
  cp docs/propulsion.md docs/drive.mp4 docs/helm-trial.mp4 docs/helm-orbit.mp4 docs/helm-contact.mp4 docs/helm-twins.mp4 docs/helm-wake.mp4 docs/helm-crew.mp4 docs/helm-drift.mp4 docs/helm-forecast.mp4 docs/helm-burn.mp4 docs/drive-*.jpg "$out/docs/"
  cp docs/mileage-*.jpg "$out/docs/"
  cp docs/midcourse.md docs/deep-*.jpg "$out/docs/"
  cp docs/starcourse.md docs/starrun-*.jpg "$out/docs/"
  cp docs/receiving.md docs/reception-*.jpg "$out/docs/"
  cp docs/outerrange.md docs/outer-*.jpg "$out/docs/"
  cp docs/quay.md docs/flightpath.mp4 docs/quay-*.jpg "$out/docs/"
  cp docs/loft.md docs/lengths.mp4 docs/loft-*.jpg "$out/docs/"
  cp docs/pilotage.md docs/guide-lights.mp4 docs/lantern-*.jpg "$out/docs/"
  cp docs/squadron.md docs/squadron.mp4 docs/armada-*.jpg docs/formation-*.jpg "$out/docs/"
  cp docs/camera.md docs/dolly-*.jpg "$out/docs/"
  cp docs/crewchart.md docs/escortmap-*.jpg "$out/docs/"
  cp docs/lookout.md docs/lookout-*.jpg "$out/docs/"
  cp docs/orient.md docs/rudder-*.jpg "$out/docs/"
  cp docs/meeting.md docs/meeting-*.jpg "$out/docs/"
  cp docs/minerals.md docs/field-*.jpg docs/dredger-*.jpg "$out/docs/"
  cp docs/distances.html docs/pairview-*.jpg "$out/docs/"
  cp docs/shipmap-*.jpg docs/continuum-*.jpg docs/post-*.jpg docs/beacon-*.jpg "$out/docs/"
  cp docs/helm-*.jpg "$out/docs/"
  cp docs/wayglass-*.jpg "$out/docs/"
  cp docs/planetshine.mp4 docs/albedo-*.jpg "$out/docs/"
  cp docs/foldcharge.mp4 docs/drawfilm-*.jpg "$out/docs/"
  cp docs/estuary.mp4 docs/estuary-*.jpg "$out/docs/"
  cp docs/sunpass.mp4 docs/sunpass-*.jpg docs/sunpair-partial.jpg docs/sunlist-{320,radius}.jpg "$out/docs/"
  cp docs/eclipse-pass.mp4 docs/passfilm-*.jpg docs/pg-*.jpg "$out/docs/"
  cp docs/along-the-axis.mp4 docs/gantry-*.jpg "$out/docs/"
  cp docs/relay-survey.mp4 docs/siting-*.jpg "$out/docs/"
  cp docs/near-and-far.mp4 docs/soundings-*.jpg "$out/docs/"
  cp docs/shortway.mp4 docs/travelbook-*.jpg "$out/docs/"
  cp docs/rangeview-*.jpg "$out/docs/"
  cp docs/lookup-*.jpg "$out/docs/"
  cp docs/tracking-*.jpg "$out/docs/"
  cp docs/interchange-*.jpg "$out/docs/"
  cp docs/{expansion.md,fieldguide.jpg,npc-fleet.png,convoy.jpg,escort-assembly.jpg,escort-cockpit.jpg,escort-chart.jpg,flight.jpg,station.jpg,fitting.jpg,market.jpg,story.jpg,violet.jpg,gardens.jpg,eclipse.jpg,survey.jpg,production.jpg,dispatch.jpg,haul.jpg,night-first.jpg,night-public.jpg,badge-wall.jpg,inks-orbit.jpg,inks-observer.jpg,inks-flight.jpg} "$out/docs/"
  cp docs/{cartography.md,approach.jpg,moonlight.jpg,accretion.jpg,ark.jpg,atlas-galaxy.jpg,atlas-region.jpg,atlas-group.jpg,atlas-diagram.jpg,atlas-customs.jpg,directory-gates.jpg,directory-arrival.jpg,guide-flight.jpg,orbit-survey.jpg,orbit-job-1.jpg,orbit-job-2.jpg,orbit-job-4.jpg,route-best.jpg,route-berth.jpg} "$out/docs/"
  cp docs/{journey-short.jpg,journey-quick.jpg,journey-stars.jpg,journey-tilt.jpg,journey-gates.jpg,journey-landing.jpg} "$out/docs/"
  cp docs/{glass-home.jpg,glass-sun.jpg,glass-block.jpg,glass-pair.jpg,glass-gate.jpg,glass-reverse.jpg,glass-transit.jpg,glass-phone.jpg,glass-chart.jpg,glass-fallback.jpg,glass-wide.jpg} "$out/docs/"
  cp docs/{watch-planet.jpg,watch-clean.jpg,watch-station.jpg,watch-gate.jpg,watch-prepare.jpg,watch-through.jpg,watch-inbound.jpg,watch-high.jpg,watch-reverse.jpg,watch-other.jpg,watch-mobile.jpg} "$out/docs/"
  cp docs/{ranges-port.jpg,ranges-picked.jpg,ranges-door.jpg,ranges-narrow.jpg,packet-trunk.jpg,packet-local.jpg,packet-ready.jpg,packet-390.jpg,packet-ticket.jpg,track-orbit.jpg,track-moon.jpg,liner-0.jpg,liner-1.jpg,liner-2.jpg,liner-3.jpg,liner-close.jpg,liner-wake.jpg,liner-identified.jpg,liner-lost.jpg} "$out/docs/"
  cp docs/{projections.jpg,near-port.jpg,near-port-zoom.jpg,near-own-zoom.jpg,near-gate.jpg,near-gate-zoom.jpg,near-arrival.jpg,near-arrival-zoom.jpg,near-gate-390.jpg,planes-leaving.jpg} "$out/docs/"
  cp docs/{planes-flying.jpg,planes-through.jpg,planes-pin.jpg,planes-moving.jpg,planes-course.jpg,near-liner.jpg,near-running.jpg,near-departed.jpg,near-returned.jpg,site-refinery.jpg} "$out/docs/"
  cp docs/{site-rim.jpg,site-neighbor.jpg,site-phone.jpg,site-lift.jpg,section-long.jpg,section-short.jpg,section-steep.jpg,section-top.jpg,section-gate-390.jpg} "$out/docs/"
  cp docs/{pier-port.jpg,pier-crane.jpg,pier-refinery.jpg,pier-assembly.jpg,pier-ice.jpg,pier-generator.jpg,pier-dial.jpg,pier-blue.jpg,pier-moon.jpg,pier-giant.jpg,pier-departure.jpg,pier-yard.jpg,pier-compact.jpg,pier-mobile.jpg,pier-depth.jpg,pier-rear.jpg} "$out/docs/"
  cp docs/{spin-home.jpg,spin-chord.jpg,spin-gate.jpg,spin-arc.jpg,spin-side.jpg,spin-outer.jpg,spin-moon.jpg,spin-tide.jpg,spin-giant.jpg,spin-shadow.jpg,spin-port.jpg,spin-steep.jpg,spin-phone.jpg,spin-list.jpg,spin-bins.jpg} "$out/docs/"
  cp docs/{survey-port.jpg,survey-warp.jpg,survey-gate.jpg,survey-link.jpg,survey-entry.jpg,survey-landing.jpg,survey-cluster.jpg,survey-target.jpg,survey-phone.jpg,survey-exterior.jpg,survey-transfer.jpg,survey-deep.jpg} "$out/docs/"
  cp docs/{relay-gate.jpg,relay-glass.jpg,relay-remote.jpg,relay-inbound.jpg,relay-back.jpg,relay-port.jpg,relay-fire.jpg,relay-hole.jpg,relay-pole.jpg,relay-compact.jpg} "$out/docs/"
  cp docs/{terminal-0.jpg,terminal-1.jpg,terminal-2.jpg,terminal-3.jpg,terminal-4.jpg,terminal-5.jpg,terminal-6.jpg,terminal-7.jpg,terminal-8.jpg,terminal-9.jpg,terminal-10.jpg,terminal-11.jpg,terminal-12.jpg,caliper-dawn.jpg,caliper-receiving.jpg,caliper-gate.jpg,caliper-plan.jpg,caliper-bridge.jpg,caliper-estuary.jpg,caliper-deep.jpg,caliper-narrow425.jpg,caliper-fallback.jpg,caliper-service.jpg,caliper-chart.jpg,caliper-dome.jpg,caliper-sun.jpg,caliper-ice.jpg,course-8.jpg,course-9.jpg,course-10.jpg,course-group.jpg} "$out/docs/"
  cp docs/{resolution-parent.jpg,resolution-detail.jpg,resolution-rim.jpg,resolution-limb-47.jpg,resolution-limb-sun.jpg,resolution-behind.jpg,resolution-block.jpg,resolution-clear.jpg,resolution-plan-detail.jpg,resolution-small375.jpg,resolution-compact.jpg,resolution-dawn.jpg,resolution-towers.jpg} "$out/docs/"
  cp docs/{chord-moon.jpg,chord-gate.jpg,chord-altitude.jpg,chord-vertical.jpg,chord-inbound.jpg,chord-430.jpg,chord-gate-compressed.jpg,course-dawn-near.jpg,course-dawn-start.jpg,course-dawn-depart.jpg,course-dawn-approach.jpg,course-dawn-record.jpg,course-dawn-arrive.jpg,course-dawn-book.jpg,course-dawn-small375.jpg,course-dawn-away.jpg,course-moon-near.jpg,course-moon-passage.jpg} "$out/docs/"
  cp docs/{dawn-harbour.jpg,dawn-harbour-bare.jpg,dawn-1-bare.jpg,dawn-1-p86.jpg,dawn-18-bare.jpg,dawn-34-bare.jpg,dawn-34-metres.jpg,dawn-35-bare.jpg,dawn-35-metres.jpg,globe-hint.jpg,globe-family.jpg,globe-chart.jpg,globe-aligned.jpg,globe-refinery.jpg,globe-elevator.jpg,surface-0-compact.jpg,surface-18-tiny.jpg,surface-10-facility.jpg,surface-34-facility.jpg,surface-from-six.jpg,orbital-night.jpg,orbital-ice.jpg,orbital-sun.jpg} "$out/docs/"
  cp docs/{final-far-plan.jpg,final-near-plan.jpg,final-port-plan.jpg,final-chart.jpg,final-menu.jpg,final-far.jpg,final-near.jpg,final-far-clear.jpg,final-near-clear.jpg,final-port.jpg,final-twelve.jpg,final-far-cross.jpg,final-danger.jpg,final-phone.jpg,skyguide-clear.jpg,skyguide-occult.jpg} "$out/docs/"
  cp docs/{eye-globe.jpg,eye-dawn.jpg,shadow-station.jpg,shadow-night.jpg,shadow-fixed.jpg,shadow-open.jpg,shadow-close.jpg,shadow-gate-clear.jpg,shadow-moving.jpg,framegate-0-34-clear.jpg,framegate-0-33-clear.jpg,framegate-0-32-clear.jpg,ice-line.jpg,sand-line.jpg,lava-line.jpg} "$out/docs/"
  cp docs/{sun-paired.jpg,sun-door.jpg,sun-disc.jpg,sun-two-skies.jpg,sun-hole.jpg,sun-reverse.jpg,sun-finder.jpg,sun-occult.jpg,meridian-port.jpg,meridian-outer.jpg} "$out/docs/"
  cp docs/{lane-near.jpg,lane-plan.jpg,lane-report.jpg,lane-night.jpg,lane-original.jpg,lane-ice.jpg,lane-chosen.jpg,lane-clear.jpg,lane-gate.jpg,lane-arrive-2.jpg,outlook-1974-sliver.jpg,outlook-controls-320-570.jpg} "$out/docs/"
  cp docs/{plate-first.jpg,plate-angle.jpg,plate-filed.jpg,arc-far.jpg,arc-image.jpg,arc-receive.jpg,arc-turn.jpg,arc-compare.jpg,arc-restored.jpg,desk-hidden.jpg,desk-local.jpg,desk-remote.jpg} "$out/docs/"
  cp docs/{rings-1-charge.jpg,rings-1-leg.jpg,rings-dock.jpg,path-0-sheath.jpg,path-0-180.jpg,path-1-180.jpg,path-2-180.jpg,path-chart-0.jpg,path-chart-16.jpg,path-log.jpg} "$out/docs/"
  cp docs/{witness-fore.jpg,witness-sheet.jpg,witness-liner.jpg,witness-track.jpg,witness-away.jpg,witness-return.jpg,witness-near.jpg,witness-small.jpg} "$out/docs/"
  cp docs/{link-hover.jpg,link-main.jpg,link-custom.jpg,link-pairs.jpg,link-all.jpg,link-nearest.jpg,link-swap.jpg,link-orbit.jpg,link-plan.jpg,link-small.jpg,link-trunks.jpg,link-region.jpg,link-outer.jpg} "$out/docs/"
  cp docs/{lightfall-home.jpg,lightfall-power.jpg,lightfall-shadow.jpg,lightfall-rim.jpg,lightfall-stations.jpg,lightfall-small.jpg,lightfall-choices.jpg,lightfall-atlas.jpg,lightfall-bright.jpg,lightfall-crescent.jpg,lightfall-gate.jpg,lightfall-night.jpg,lightfall-snow.jpg,lightfall-transit.jpg,lightfall-travel.jpg,lightfall-crown.jpg} "$out/docs/"
  cp docs/{moon-station.jpg,moon-depart.jpg,moon-far.jpg,moon-spot.jpg,moon-plan.jpg,moon-actual.jpg,moon-gate.jpg,moon-lens.jpg,moon-surface.jpg,moon-comparison.jpg,moon-warp.jpg,moon-norings.jpg,moon-magma.jpg,moon-satellite.jpg,moon-dark.jpg,moon-map.jpg,moon-search.jpg,moon-phone.jpg,moon-phone-chart.jpg,moon-ember-chart.jpg} "$out/docs/"
  cp docs/{race-one.jpg,race-two.jpg,race-transfer.jpg,race-door.jpg,race-receive.jpg,race-lens.jpg,race-port.jpg,race-chart.jpg,race-local.jpg,race-bay.jpg,race-body.jpg,race-guidance.jpg,race-look.jpg,race-lookout.jpg,race-park.jpg,race-options.jpg,race-dawn.jpg,race-aft.jpg,race-zero.jpg,race-small.jpg,race-mid.jpg} "$out/docs/"
  cp docs/{cup-choose.jpg,cup-itinerary.jpg,cup-ice.jpg,cup-bay.jpg,cup-line.jpg,cup-top.jpg,cup-wait.jpg,cup-cross.jpg,cup-pb.jpg,cup-gold.jpg,cup-bronze.jpg,cup-split.jpg,cup-buoy.jpg,cup-again.jpg,cup-meet.jpg,cup-one.jpg,cup-entry.jpg,cup-watch.jpg,cup-narrow.jpg,cup-away.jpg,cup-stop.jpg} "$out/docs/"
  cp docs/{reel-pier.jpg,reel-ready.jpg,reel-out.jpg,reel-stars.jpg,reel-light.jpg,reel-fold.jpg,reel-range.jpg,reel-gate.jpg,reel-bridge.jpg,reel-arrival.jpg,reel-fast.jpg,reel-land.jpg,reel-shore.jpg,reel-normal.jpg,reel-tall.jpg,reel-brake.jpg,reel-small.jpg,reel-ice.jpg,reel-approach.jpg,reel-mouth.jpg,reel-set.jpg,reel-moon.jpg,reel-crescent.jpg,reel-port.jpg,reel-edge.jpg} "$out/docs/"
  cp docs/{mark-overview.jpg,mark-directory.jpg,mark-chart.jpg,mark-lanes1704.jpg,mark-lanes390.jpg,mark-lanes320.jpg,span-port.jpg,span-moon.jpg,span-local-port.jpg,span-twoways.jpg,span-vane-port.jpg,span-deep.jpg,span-spine-port.jpg,span-switch.jpg,span-beyond.jpg,span-far.jpg,span-tall.jpg,span-narrow.jpg,portal-0-front.jpg,portal-0-edge.jpg,portal-0-reverse.jpg,portal-0-close.jpg,portal-0-desk.jpg,portal-1-front.jpg,portal-1-edge.jpg,portal-1-reverse.jpg,portal-1-close.jpg,portal-1-desk.jpg,portal-2-front.jpg,portal-2-edge.jpg,portal-2-reverse.jpg,portal-2-close.jpg,portal-2-desk.jpg} "$out/docs/"
  cp docs/{broker-ports.jpg,broker-metric.jpg,broker-rates.jpg,broker-390.jpg,broker-320-chart.jpg,broker-390-detail.jpg,broker-enlarge.jpg,broker-risk.jpg,broker-local.jpg,broker-loaded.jpg,alloy-0-34.jpg,alloy-16-31.jpg,alloy-1421-19.jpg,alloy-arrival.jpg,alloy-receipt.jpg,alloy-wallet.jpg} "$out/docs/"
  cp docs/nadir-*.jpg "$out/docs/"
  cp docs/sisterports.mp4 docs/sister-*.jpg "$out/docs/"
  cp docs/longlook.mp4 docs/long-*.jpg "$out/docs/"
  cp docs/zenith.mp4 docs/zenith-*.jpg "$out/docs/"
  cp docs/feeder.mp4 docs/feeder-*.jpg "$out/docs/"
  cp docs/foundry.mp4 docs/foundry-*.jpg "$out/docs/"
  cp docs/sundial.mp4 docs/sundial-*.jpg "$out/docs/"
  cp docs/equator-*.jpg "$out/docs/"
  cp docs/annuli.mp4 docs/annuli-*.jpg "$out/docs/"
  cp docs/twoharbors.mp4 docs/portlight-*.jpg "$out/docs/"
  cp docs/skybridge.mp4 docs/hemisphere-*.jpg "$out/docs/"
  cp docs/beyondlimb.mp4 docs/beam-*.jpg "$out/docs/"
  cp docs/depthpass.mp4 docs/depth-*.jpg "$out/docs/"
  cp docs/landfall.mp4 docs/landfall-*.jpg "$out/docs/"
  cp docs/{incline-cell.jpg,incline-overhead.jpg,incline-rise.jpg,incline-initial.jpg,incline-section.jpg,incline-arc.jpg,incline-dive.jpg,incline-exit.jpg,incline-bookmark.jpg,incline-witness.jpg,incline-lifting.jpg} "$out/docs/"
  cp docs/{measure-harbour.jpg,measure-berth.jpg,measure-beacon.jpg,measure-skim.jpg,measure-profile.jpg,measure-inside.jpg,measure-transit.jpg,measure-arrival.jpg,measure-mobile.jpg} "$out/docs/"
  cp docs/{route-arrive.jpg,route-approach.jpg,route-control.jpg,route-pivot.jpg,route-courier.jpg,route-tide.jpg,route-city.jpg} "$out/docs/"
  cp docs/{radial-bearing,radial-opposite,radial-in-landed,radial-in-receipt,radial-moon,radial-moon-landed,radial-far-landed,radial-pole-landed,radial-limits-320}.jpg "$out/docs/"
  cp docs/{wave-volume.jpg,wave-six.jpg,wave-wide.jpg,wave-compare.jpg,wave-resolved.jpg,wave-lunar.jpg,wave-public.jpg,wave-outer.jpg,wave-moving.jpg,wave-meeting.jpg,wave-back.jpg} "$out/docs/"
  cp docs/{pin-section,pin-remote,pin-arrival,pin-interstellar,pin-itinerary,pin-approach,pin-end}.jpg "$out/docs/"
  cp docs/{axis-west,axis-east,axis-turn,axis-bridge,axis-steep,axis-plate,axis-offside}.jpg "$out/docs/"
  cp docs/{lens-apex,lens-berth,lens-ice,lens-shadow,lens-shore,lens-return}.jpg "$out/docs/"
  cp docs/{cloud-home,cloud-sea,cloud-shift,cloud-pole,cloud-side,cloud-voyage,cloud-mobile,cloud-port}.jpg "$out/docs/"
  cp docs/{scale.md,scale-port.jpg,scale-portscale.jpg,scale-linear.jpg,scale-pair.jpg,scale-family.jpg,scale-pass.jpg} "$out/docs/"
  cp docs/{atlas-landscape.jpg,atlas-landscape-region.jpg,sight.jpg,occult.jpg,passage.jpg,threshold.jpg,skies.jpg} "$out/docs/"
  sed 's|go run ./cmd/vault|./starwake-vault|g;s|go run ./cmd/server|./starwake|g' docs/expansion.md > "$out/docs/expansion.md"
}

# Reconnect the portable manuals only to films actually present in this edition.
link_recordings() {
  local dir="$1" rules="$work/recordings.sed" movie key article
  : > "$rules"
  for movie in "$dir"/*.mp4; do
    [[ -f "$movie" ]] || continue
    key="${movie##*/}"
    key="${key%.mp4}"
    [[ "$key" =~ ^[a-zA-Z0-9_-]+$ ]] || continue
    printf 's|](https://ly0\\.github\\.io/starwake/films/%s/|](%s.mp4|g\n' "$key" "$key" >> "$rules"
  done
  for article in "$dir"/*.md; do
    sed -f "$rules" "$article" > "$work/article.md"
    mv "$work/article.md" "$article"
  done
}

for pair in darwin-arm64 linux-amd64 linux-arm64; do
  name="starwake-$pair"
  out="$work/$name"
  mkdir "$out"
  GOOS="${pair%-*}" GOARCH="${pair#*-}" CGO_ENABLED=0 go build -trimpath -ldflags '-s -w' -o "$out/starwake" ./cmd/server
  GOOS="${pair%-*}" GOARCH="${pair#*-}" CGO_ENABLED=0 go build -trimpath -ldflags '-s -w' -o "$out/starwake-vault" ./cmd/vault
  cp -R web "$out/"
  cp start.command "$out/"
  mkdir "$out/docs"
  # All editions contain the same game, current article, recording
  # and stills. Older guides can use stills in place of full videos.
  cp docs/flight-school.html docs/flight-school.mp4 "$out/docs/"
  cp docs/gate-flight.md docs/gate-auto.jpg docs/jurisdiction.md docs/circuit-* "$out/docs/"
  cp docs/castoff.md docs/castoff.mp4 docs/castoff.html docs/castoff-track.json docs/castoff-*.jpg "$out/docs/"
  cp docs/stowage.md docs/stowage.mp4 docs/stowage-*.jpg "$out/docs/"
  cp docs/berthing.md docs/berthing.mp4 docs/berthing-*.jpg "$out/docs/"
  cp docs/ranging.md docs/ranging-*.jpg "$out/docs/"
  cp docs/assay.md docs/assay-*.jpg "$out/docs/"
  for entry in overrun:overrun watch:parallel rescue:whalelight lensing:embersea search:coldchain \
               designs:dispatchfit abyss:abyss keel:keel airwaves:airwaves runway:runway mechanism:mechanism; do
    article="${entry%:*}"
    film="${entry#*:}"
    cp docs/"$film"-*.jpg "$out/docs/"
    if [[ "$edition" == "--lite" ]]; then
      sed -E -f tools/flight-stills.sed "docs/$article.md" > "$out/docs/$article.md"
    else
      cp "docs/$article.md" "docs/$film.mp4" "$out/docs/"
    fi
  done
  case "$edition" in
    --lite) sed -E -f tools/flight-stills.sed docs/play.txt > "$out/README.txt" ;;
    --play) cp docs/play.txt "$out/README.txt" ;;
    full)
      cp docs/quickstart.txt "$out/README.txt"
      copy_library "$out"
      ;;
  esac
  link_recordings "$out/docs"
  cp "$license" "$out/gorilla.LICENSE"
  go_license="$(go env GOROOT)/LICENSE"
  if [[ ! -f "$go_license" ]]; then go_license="$(go env GOROOT)/../LICENSE"; fi
  cp "$go_license" "$out/go.LICENSE"
  if [[ $pair == darwin-* ]]; then
    (cd "$work" && zip -q -r "$name.zip" "$name")
    mv "$work/$name.zip" dist/
  else
    tar -C "$work" -czf "dist/$name.tar.gz" "$name"
  fi
  # Retire this temporary tree before copying the next platform.
  rm -rf "$out"
done
(cd dist && shasum -a 256 starwake-darwin-arm64.zip starwake-linux-amd64.tar.gz starwake-linux-arm64.tar.gz > SHA256SUMS)
