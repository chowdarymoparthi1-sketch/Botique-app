/*
# Add work_sections column to orders for separate work tracking

1. Modified Tables
- `orders` — adds a new nullable text column `work_sections`.
  Stores the active work sections for an order as a comma-separated string:
  'stitching', 'maggam', or 'stitching,maggam'.
  NULL means legacy orders (created before this feature) — they behave
  exactly as before for full backward compatibility.
2. Important Notes
- Non-destructive: uses IF NOT EXISTS conditional add with NULL default.
- Existing rows get NULL, so no existing logic changes.
- The owner chooses sections during order creation. Completion is tracked
  per section based on order_assignments. An order is "completed" only when
  all active sections have all their assignments completed.
*/

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_name = 'orders' AND column_name = 'work_sections') THEN
    ALTER TABLE orders ADD COLUMN work_sections text;
  END IF;
END $$;
