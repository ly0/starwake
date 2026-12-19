package main

import (
	"bytes"
	"github.com/gorilla/websocket"
)

// Flight mode remains comparable to the original experiment. Career mode
// additionally exercises private state, market matching and timed jobs.
var (
	careerRead     = []byte(`{"op":"brief"}`)
	marketRead     = []byte(`{"op":"brief","mode":"exchange","item":1}`)
	socialRead     = []byte(`{"op":"brief","mode":"social"}`)
	mapRead        = []byte(`{"op":"brief","mode":"atlas"}`)
	training       = []byte(`{"op":"train","item":1}`)
	courseAccepted = []byte("已加入研习队列")
	orderNotice    = []byte("已成交 ")
	noFill         = []byte("已成交 0，")
	profileType    = []byte(`{"type":"brief"`)
	survey         = [][]byte{
		[]byte(`{"op":"scan"}`), []byte(`{"op":"mine","target":"a1"}`),
		[]byte(`{"op":"boost"}`), []byte(`{"op":"mine","target":"a2"}`),
		[]byte(`{"op":"dock"}`), []byte(`{"op":"boost"}`),
		[]byte(`{"op":"sell","value":0}`), []byte(`{"op":"undock"}`),
	}
	patrol = [][]byte{
		[]byte(`{"op":"attack","target":"p1"}`), []byte(`{"op":"boost"}`),
		[]byte(`{"op":"cycle","target":"p2"}`), []byte(`{"op":"orbit","target":"p2","value":5}`),
		[]byte(`{"op":"repair"}`), []byte(`{"op":"attack","target":"p3"}`),
		[]byte(`{"op":"cease"}`), []byte(`{"op":"orbit","target":"port"}`),
	}
	dock  = []byte(`{"op":"dock"}`)
	boost = []byte(`{"op":"boost"}`)
	asks  = [][]byte{
		[]byte(`{"op":"vendor","mode":"buy","item":1,"value":2,"price":5000}`),
		[]byte(`{"op":"order","mode":"sell","item":1,"value":2,"price":150}`),
		[]byte(`{"op":"settle"}`),
	}
	bids = [][]byte{
		[]byte(`{"op":"order","mode":"buy","item":1,"value":2,"price":155}`),
		[]byte(`{"op":"warehouse","mode":"withdraw","item":1}`),
		[]byte(`{"op":"vendor","mode":"sell","item":1,"value":2,"price":1}`),
	}
)

func writeCareer(conn *websocket.Conn) error {
	for _, m := range [][]byte{training, careerRead, socialRead} {
		if err := conn.WriteMessage(websocket.TextMessage, m); err != nil {
			return err
		}
	}
	return nil
}

// Spread roles within each of the 4096 destinations, even though the
// default placement policy visits the same sector every 4096 logins.
func careerCommand(index, round int) (action, extra []byte) {
	role := (index + index/4096) % 8
	if role < 2 {
		extra = marketRead
		switch round {
		case 0:
			return dock, extra
		case 1:
			return boost, extra
		}
		if role == 0 {
			return asks[(round-2)%len(asks)], extra
		}
		return bids[(round-2)%len(bids)], extra
	}
	switch {
	case (index+round)%311 == 0:
		extra = mapRead
	case (index+round)%31 == 0:
		extra = socialRead
	case (index+round)%3 == 0:
		extra = careerRead
	}
	switch role {
	case 2, 3:
		return survey[round%len(survey)], extra
	case 4, 5:
		return patrol[round%len(patrol)], extra
	default:
		return moves[(round+index)%len(moves)], extra
	}
}
func (s *state) acknowledge(data []byte, seen *bool) {
	if bytes.HasPrefix(data, profileType) {
		if !*seen {
			s.profiles.Add(1)
			*seen = true
		}
		return
	}
	if bytes.Contains(data, courseAccepted) {
		s.training.Add(1)
	}
	if bytes.Contains(data, orderNotice) {
		s.orders.Add(1)
		if !bytes.Contains(data, noFill) {
			s.filled.Add(1)
		}
	}
}
