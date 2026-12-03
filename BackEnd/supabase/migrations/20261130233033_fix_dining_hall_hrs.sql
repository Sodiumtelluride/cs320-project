update public.locations
set opens_at = '07:00', closes_at = '00:00'
where name ='worcester';

update public.locations 
set opens_at = '11:00', closes_at = '00:00'
where name = 'berkshire';

update public.locations 
set opens_at = '07:00', closes_at = '21:00'
where name = 'franklin';

update public.locations 
set opens_at = '07:00', closes_at = '21:00'
where name = 'hampshire';