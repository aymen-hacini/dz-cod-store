ALTER TABLE "orders" ADD COLUMN "carrier_status" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "carrier_synced_at" timestamp with time zone;