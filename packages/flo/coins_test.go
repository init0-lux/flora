package flo

import (
	"encoding/json"
	"testing"
)

func TestExactRPCAmounts(t *testing.T) {
	for input, want := range map[string]Coins{"0": 0, "0.29": 29000000, "0.00000001": 1, "90071992.54740993": 9007199254740993} {
		var amount Coins
		if err := json.Unmarshal([]byte(input), &amount); err != nil || amount != want {
			t.Fatalf("%s: %v %d", input, err, amount)
		}
		b, err := json.Marshal(amount)
		if err != nil || json.Unmarshal(b, &amount) != nil || amount != want {
			t.Fatal("round trip", input)
		}
	}
	for _, input := range []string{"null", "-1", "0.000000001", "100000000000", "1e1000"} {
		var amount Coins
		if json.Unmarshal([]byte(input), &amount) == nil {
			t.Fatal(input)
		}
	}
}

func TestMissingPrevoutAndValue(t *testing.T) {
	for _, data := range []string{`{"vin":[{"txid":"abc"}]}`, `{"vout":[{"n":0,"scriptPubKey":{}}]}`, `{"vout":[{"value":0,"scriptPubKey":{}}]}`} {
		var tx Transaction
		if json.Unmarshal([]byte(data), &tx) == nil {
			t.Fatalf("accepted %s", data)
		}
	}
}
