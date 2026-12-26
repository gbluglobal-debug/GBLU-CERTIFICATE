create table admins(user_id uuid primary key references auth.users, role text not null check(role in('owner','editor')));
create table programs(id uuid primary key default gen_random_uuid(), code text not null check(code~'^[A-Z0-9]+$'), year int not null, name text not null, last_no int not null default 0, unique(code,year));
create sequence member_seq;
create table members(id uuid primary key default gen_random_uuid(), member_no text unique not null default 'GBLU-M-'||lpad(nextval('member_seq')::text,4,'0'), full_name text not null check(trim(full_name)<>''), notes text, archived boolean not null default false, created_at timestamptz default now());
create table certificates(code text primary key, member_id uuid not null references members, program_id uuid not null references programs, title text not null, achievement text not null, description text not null, issue_date date, status text not null default 'valid' check(status in('pending','valid','revoked','reissued')), issued_by uuid default auth.uid(), created_at timestamptz default now());
create table audit(id bigserial primary key, at timestamptz default now(), actor uuid default auth.uid(), action text, record jsonb);

create function is_admin() returns boolean language sql security definer set search_path=public as $$select exists(select 1 from admins where user_id=auth.uid())$$;
create function log_it() returns trigger language plpgsql security definer set search_path=public as $$begin insert into audit(action,record) values(tg_op||' '||tg_table_name,to_jsonb(new)); return new; end$$;
create trigger a1 after insert or update on certificates for each row execute function log_it();
create trigger a2 after insert or update on members for each row execute function log_it();

alter table admins enable row level security; alter table programs enable row level security;
alter table members enable row level security; alter table certificates enable row level security; alter table audit enable row level security;
create policy self on admins for select using(user_id=auth.uid());
create policy p on programs for all using(is_admin()) with check(is_admin());
create policy m on members for all using(is_admin()) with check(is_admin());
create policy cr on certificates for select using(is_admin());
create policy cu on certificates for update using(is_admin()) with check(is_admin());
create policy ar on audit for select using(is_admin());

-- Numbering and saving happen in one transaction, so codes cannot collide.
create function issue_certificate(p_program uuid,p_name text,p_title text,p_achievement text,p_description text,p_date date) returns text language plpgsql security definer set search_path=public as $$
declare m uuid; n int; pr programs; c text; k int;
begin
 if not is_admin() then raise exception 'Not authorized'; end if;
 select count(*) into k from members where lower(full_name)=lower(trim(p_name));
 if k>1 then raise exception 'Several members are named %. Enter the member ID instead.',p_name; end if;
 select id into m from members where lower(full_name)=lower(trim(p_name)) or member_no=trim(p_name);
 if m is null then
  if trim(p_name) like 'GBLU-M-%' then raise exception 'Unknown member ID'; end if;
  insert into members(full_name) values(trim(p_name)) returning id into m; end if;
 select * into pr from programs where id=p_program for update;
 n:=pr.last_no;
 loop n:=n+1; c:=format('GBLU-%s-%s-%s',pr.code,pr.year,lpad(n::text,greatest(3,length(n::text)),'0'));
  exit when not exists(select 1 from certificates where code=c); end loop;
 update programs set last_no=n where id=pr.id;
 insert into certificates(code,member_id,program_id,title,achievement,description,issue_date) values(c,m,pr.id,p_title,p_achievement,p_description,p_date);
 return c;
end$$;

create function verify_certificate(p_code text) returns table(code text,recipient text,title text,achievement text,program text,issue_date date,status text) language sql security definer set search_path=public as $$
 select c.code,m.full_name,c.title,c.achievement,p.name,c.issue_date,c.status from certificates c join members m on m.id=c.member_id join programs p on p.id=c.program_id where c.code=upper(trim(p_code))$$;

-- Official assets: private bucket, readable by admins, changed only by the owner.
insert into storage.buckets(id,name,public) values('assets','assets',false);
create policy ar1 on storage.objects for select using(bucket_id='assets' and public.is_admin());
create policy aw on storage.objects for insert with check(bucket_id='assets' and exists(select 1 from public.admins where user_id=auth.uid() and role='owner'));
create policy au on storage.objects for update using(bucket_id='assets' and exists(select 1 from public.admins where user_id=auth.uid() and role='owner'));

-- The three certificates already issued (no issue date was given).
with p as(insert into programs(code,year,name,last_no) values('BIDC',2026,'GBLU Team Business Idea Development Challenge',3) returning id),
m as(insert into members(full_name) values('Yabelo Getu'),('Arsema Mekonnen'),('Daniel Birhanu') returning id,full_name)
insert into certificates(code,member_id,program_id,title,achievement,description)
select 'GBLU-BIDC-2026-00'||case m.full_name when 'Yabelo Getu' then 1 when 'Arsema Mekonnen' then 2 else 3 end, m.id,p.id,'Certificate of Achievement','Winning Member – Team B','In recognition of outstanding teamwork, dedication, commitment, collaboration, and successful achievement as a winning member of the' from m,p;
