package main

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/gofiber/fiber/v2"
	"github.com/init0-lux/flora/packages/db/repository"
)

// AddressResponse mirrors the Blockbook address shape.
type AddressResponse struct {
	Address            string `json:"address"`
	Balance            string `json:"balance"`
	Received           string `json:"totalReceived"`
	Sent               string `json:"totalSent"`
	Txs                int64  `json:"txs"`
	UnconfirmedBalance string `json:"unconfirmedBalance"`
	UnconfirmedTxs     int64  `json:"unconfirmedTxs"`
}

func (h *handler) getAddress(c *fiber.Ctx) error {
	address := c.Params("address")
	if address == "" {
		return c.Status(400).JSON(fiber.Map{"error": "address is required"})
	}

	ctx := context.Background()
	bal, err := h.db.GetAddressBalance(ctx, address)
	if errors.Is(err, pgx.ErrNoRows) {
		return c.Status(404).JSON(fiber.Map{"error": "address not indexed"})
	}
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "address balance unavailable"})
	}

	return c.JSON(AddressResponse{
		Address:            address,
		Balance:            formatAmount(bal.Balance),
		Received:           formatAmount(bal.Received),
		Sent:               formatAmount(bal.Sent),
		Txs:                bal.Txs,
		UnconfirmedBalance: "0",
		UnconfirmedTxs:     0,
	})
}

func (h *handler) getAddressTxs(c *fiber.Ctx) error {
	address := c.Params("address")
	if address == "" {
		return c.Status(400).JSON(fiber.Map{"error": "address is required"})
	}

	page, limit := parsePagination(c)
	offset := (page - 1) * limit

	ctx := context.Background()

	totalCount, err := h.db.GetAddressTxCount(ctx, address)
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "address history unavailable"})
	}
	totalPages := int(totalCount) / limit
	if int(totalCount)%limit > 0 {
		totalPages++
	}

	items, err := h.db.GetAddressTxs(ctx, repository.GetAddressTxsParams{
		Address: address,
		Limit:   int32(limit),
		Offset:  int32(offset),
	})
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "address history unavailable"})
	}

	height, err := h.db.GetLatestBlockHeight(ctx)
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "indexed height unavailable"})
	}

	txItems := make([]TransactionResponse, 0, len(items))
	for _, item := range items {
		txItems = append(txItems, TransactionResponse{
			TxID:          item.Txid,
			Hash:          item.Hash,
			Size:          item.Size,
			VSize:         item.Vsize,
			BlockHash:     item.BlockHash,
			BlockHeight:   item.BlockHeight,
			BlockTime:     item.BlockTime,
			Confirmations: height - item.BlockHeight + 1,
			Coinbase:      item.Coinbase,
		})
	}

	return c.JSON(fiber.Map{
		"page": page, "totalPages": totalPages, "itemsOnPage": len(txItems), "items": txItems,
	})
}
