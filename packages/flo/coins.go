package flo

import (
	"bytes"
	"fmt"
	"strconv"
)

// Coins stores the exact number of base units in a nonnegative RPC amount.
// Core writes decimal numbers with up to eight fractional digits.
type Coins int64

func (c *Coins) UnmarshalJSON(raw []byte) error {
	whole, frac, _ := bytes.Cut(raw, []byte("."))
	if len(whole) == 0 || len(frac) > 8 {
		return fmt.Errorf("invalid FLO amount")
	}
	for _, part := range [][]byte{whole, frac} {
		for _, digit := range part {
			if digit < '0' || digit > '9' {
				return fmt.Errorf("invalid FLO amount")
			}
		}
	}
	digits := string(whole) + string(frac) + "00000000"[:8-len(frac)]
	n, err := strconv.ParseInt(digits, 10, 64)
	if err != nil {
		return fmt.Errorf("FLO amount out of range")
	}
	*c = Coins(n)
	return nil
}
func (c Coins) MarshalJSON() ([]byte, error) {
	if c < 0 {
		return nil, fmt.Errorf("negative FLO amount")
	}
	return []byte(fmt.Sprintf("%d.%08d", c/100000000, c%100000000)), nil
}
