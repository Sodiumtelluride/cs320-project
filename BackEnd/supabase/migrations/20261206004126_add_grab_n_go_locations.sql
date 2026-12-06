insert into public.locations (name)
values
    ('Berkshire Grab ‘N Go'),
    ('Worcester Grab ‘N Go'),
    ('Franklin Grab ‘N Go'),
    ('Hampshire Grab ‘N Go')
on conflict (name) do nothing;