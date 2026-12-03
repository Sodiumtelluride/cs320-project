alter table public.locations
    add column opens_at time,
    add column closes_at time,
    add column hours_date date;
    

update public.locations
set opens_at = '07:00', closes_at = '00:00'
where name ='Worcester';

update public.locations 
set opens_at = '11:00', closes_at = '00:00'
where name = 'Berkshire';

update public.locations 
set opens_at = '07:00', closes_at = '21:00'
where name = 'Franklin';

update public.locations 
set opens_at = '07:00', closes_at = '21:00'
where name = 'Hampshire';
