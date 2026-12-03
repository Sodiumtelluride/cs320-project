ALTER TABLE public.meal_items
    ADD COLUMN price text;

ALTER TABLE public.menu_items
    DROP COLUMN price;