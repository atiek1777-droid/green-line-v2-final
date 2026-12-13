-- =====================================================================
-- GREEN LINE — مغسلة الخط الأخضر | نظام الكاشير والإدارة
-- نفّذ هذا الملف كاملاً في Supabase ▸ SQL Editor ▸ New query ▸ Run
-- يمكن إعادة تشغيله بأمان (idempotent) على مشروع جديد أو موجود.
-- لا يحتوي أي مفاتيح أو كلمات مرور.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) بذور الأدوار: البريد → الدور عند إنشاء الحساب (غيّرها قبل إنشاء الحسابات)
-- ---------------------------------------------------------------------
create table if not exists public.role_seed (
  email text primary key,
  role  text not null check (role in ('manager','cashier'))
);
insert into public.role_seed (email, role) values
  ('1@greenline.com', 'manager'),
  ('2@greenline.com', 'cashier')
on conflict (email) do nothing;

-- ---------------------------------------------------------------------
-- 1) الجداول
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text,
  role       text not null default 'cashier' check (role in ('manager','cashier')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.employees (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null check (length(trim(full_name)) >= 2),
  phone      text,
  job_title  text,
  hired_at   date,
  active     boolean not null default true,
  notes      text,
  created_at timestamptz not null default now()
);

-- بيانات الراتب منفصلة في جدول للمدير فقط (لا يقرأها الكاشير إطلاقاً)
create table if not exists public.employee_compensation (
  employee_id     uuid primary key references public.employees(id) on delete cascade,
  base_salary     numeric(12,2) not null default 0 check (base_salary >= 0),
  commission_rate numeric(5,2)  not null default 0 check (commission_rate between 0 and 100),
  updated_at      timestamptz not null default now()
);
create table if not exists public.employee_advances (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.employees(id) on delete cascade,
  amount       numeric(12,2) not null check (amount > 0),
  advance_date date not null default current_date,
  note         text,
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now()
);
create table if not exists public.employee_deductions (
  id             uuid primary key default gen_random_uuid(),
  employee_id    uuid not null references public.employees(id) on delete cascade,
  amount         numeric(12,2) not null check (amount > 0),
  deduction_date date not null default current_date,
  reason         text,
  created_by     uuid references auth.users(id) default auth.uid(),
  created_at     timestamptz not null default now()
);
create table if not exists public.employee_commissions (
  id              uuid primary key default gen_random_uuid(),
  employee_id     uuid not null references public.employees(id) on delete cascade,
  amount          numeric(12,2) not null check (amount > 0),
  commission_date date not null default current_date,
  note            text,
  created_by      uuid references auth.users(id) default auth.uid(),
  created_at      timestamptz not null default now()
);
create index if not exists adv_emp_idx  on public.employee_advances (employee_id, advance_date);
create index if not exists ded_emp_idx  on public.employee_deductions (employee_id, deduction_date);
create index if not exists comm_emp_idx on public.employee_commissions (employee_id, commission_date);

create table if not exists public.services (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique check (length(trim(name)) >= 2),
  kind             text not null check (kind in ('sized','flat')),
  image            text,
  loyalty_eligible boolean not null default true,
  active           boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now()
);
create table if not exists public.service_prices (
  service_id uuid not null references public.services(id) on delete cascade,
  size_class text not null check (size_class in ('small','medium','large','flat')),
  price      numeric(12,2) not null check (price >= 0),
  updated_at timestamptz not null default now(),
  primary key (service_id, size_class)
);

create table if not exists public.vehicles (
  id               uuid primary key default gen_random_uuid(),
  plate            text not null unique,
  car_type         text,
  size_class       text check (size_class in ('small','medium','large')),
  phone            text,
  loyalty_progress int not null default 0 check (loyalty_progress >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists vehicles_phone_idx on public.vehicles (phone);

create table if not exists public.counters (
  name  text primary key,
  value bigint not null
);
insert into public.counters (name, value) values ('invoice', 0) on conflict (name) do nothing;

create table if not exists public.invoices (
  id               uuid primary key default gen_random_uuid(),
  invoice_no       bigint not null unique,
  request_id       uuid   not null unique,            -- يمنع تكرار الفاتورة عند إعادة الإرسال
  invoice_date     date   not null,
  vehicle_id       uuid references public.vehicles(id) on delete set null,
  plate            text not null,
  car_type         text,
  size_class       text not null check (size_class in ('small','medium','large')),
  phone            text,
  employee_id      uuid references public.employees(id) on delete set null,
  employee_name    text,
  payment_method   text not null check (payment_method in ('cash','card','transfer')),
  payment_status   text not null check (payment_status in ('paid','unpaid','cancelled')),
  subtotal         numeric(12,2) not null check (subtotal >= 0),
  discount_amount  numeric(12,2) not null default 0 check (discount_amount >= 0),
  discount_reason  text,
  discount_by      uuid references auth.users(id),
  total            numeric(12,2) not null check (total >= 0),
  reward_used      boolean not null default false,
  loyalty_counted  boolean not null default false,
  notes            text,
  created_by       uuid not null references auth.users(id),
  created_by_name  text,
  created_at       timestamptz not null default now(),
  paid_at          timestamptz,
  cancelled_at     timestamptz,
  cancelled_by     uuid references auth.users(id),
  cancel_reason    text,
  check (discount_amount <= subtotal)
);
create index if not exists invoices_date_idx   on public.invoices (invoice_date);
create index if not exists invoices_plate_idx  on public.invoices (plate);
create index if not exists invoices_emp_idx    on public.invoices (employee_id, invoice_date);
create index if not exists invoices_created_ix on public.invoices (created_at desc);

create table if not exists public.invoice_items (
  id               uuid primary key default gen_random_uuid(),
  invoice_id       uuid not null references public.invoices(id) on delete cascade,
  service_id       uuid references public.services(id) on delete set null,
  service_name     text not null,
  size_class       text,
  original_price   numeric(12,2) not null check (original_price >= 0),  -- السعر وقت البيع
  unit_price       numeric(12,2) not null check (unit_price >= 0),      -- السعر النهائي
  is_custom        boolean not null default false,
  custom_reason    text,
  is_free_reward   boolean not null default false,
  loyalty_eligible boolean not null default false,
  added_by         uuid references auth.users(id),
  sort             int not null default 0
);
create index if not exists items_invoice_idx on public.invoice_items (invoice_id);
create index if not exists items_service_idx on public.invoice_items (service_id);

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category     text not null default 'أخرى',
  description  text,
  amount       numeric(12,2) not null check (amount > 0),
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists expenses_date_idx on public.expenses (expense_date);

create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into public.settings (key, value) values
  ('shop_name',            to_jsonb('مغسلة الخط الأخضر'::text)),
  ('shop_phone',           to_jsonb('0558544362'::text)),
  ('currency',             to_jsonb('ريال'::text)),
  ('loyalty_every',        to_jsonb(4)),                              -- 4 غسلات مدفوعة ← الخامسة مجانية
  ('allow_custom_services',to_jsonb('cashier_with_reason'::text))     -- manager_only | cashier_with_reason | disabled
on conflict (key) do nothing;

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_email text,
  action      text not null,
  entity      text,
  entity_id   text,
  details     jsonb
);
create index if not exists audit_at_idx on public.audit_log (at desc);

-- ---------------------------------------------------------------------
-- 2) دوال الأدوار (SECURITY DEFINER + search_path ثابت)
-- ---------------------------------------------------------------------
create or replace function public.app_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active;
$$;
create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'manager', false);
$$;
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.app_role() is not null;
$$;

create or replace function public.log_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (actor, actor_email, action, entity, entity_id, details)
  values (auth.uid(), (select email from public.profiles where id = auth.uid()), p_action, p_entity, p_entity_id, p_details);
end;
$$;

-- ---------------------------------------------------------------------
-- 3) إنشاء الملف الشخصي تلقائياً عند إنشاء حساب في Authentication
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce((select s.role from public.role_seed s where lower(s.email) = lower(new.email)), 'cashier')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users for each row execute function public.handle_new_user();

-- للحسابات المنشأة قبل تشغيل هذا الملف
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, split_part(u.email, '@', 1),
       coalesce((select s.role from public.role_seed s where lower(s.email) = lower(u.email)), 'cashier')
from auth.users u
on conflict (id) do nothing;

-- منع المستخدم من تغيير دوره أو تفعيله بنفسه، ومنع غير المدير من أي تعديل
create or replace function public.protect_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.id <> old.id or new.email <> old.email then
    raise exception 'لا يمكن تغيير المعرّف أو البريد' using errcode = '42501';
  end if;
  if auth.uid() is not null then
    if not public.is_manager() then
      raise exception 'غير مصرح' using errcode = '42501';
    end if;
    if old.id = auth.uid() and (new.role <> old.role or new.active <> old.active) then
      raise exception 'لا يمكنك تغيير دورك أو تعطيل حسابك بنفسك' using errcode = '42501';
    end if;
  end if;
  if new.role <> old.role or new.active <> old.active then
    perform public.log_audit('profile_change', 'profile', old.id::text,
      jsonb_build_object('email', old.email, 'role_old', old.role, 'role_new', new.role, 'active_old', old.active, 'active_new', new.active));
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile();

-- ---------------------------------------------------------------------
-- 4) سجل التدقيق لتغييرات الأسعار والإعدادات
-- ---------------------------------------------------------------------
create or replace function public.audit_price_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_sid  uuid;
  v_size text;
  v_old  numeric;
  v_new  numeric;
  v_name text;
begin
  if tg_op = 'DELETE' then
    v_sid := old.service_id; v_size := old.size_class; v_old := old.price; v_new := null;
  elsif tg_op = 'INSERT' then
    v_sid := new.service_id; v_size := new.size_class; v_old := null; v_new := new.price;
  else
    v_sid := new.service_id; v_size := new.size_class; v_old := old.price; v_new := new.price;
    if v_old is not distinct from v_new then return new; end if;
  end if;
  select name into v_name from public.services where id = v_sid;
  perform public.log_audit('price_change', 'service_price', v_sid::text,
    jsonb_build_object('service', v_name, 'size', v_size, 'old', v_old, 'new', v_new, 'op', tg_op));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists service_prices_audit on public.service_prices;
create trigger service_prices_audit after insert or update or delete on public.service_prices
  for each row execute function public.audit_price_change();

create or replace function public.audit_setting_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_old jsonb := null;
begin
  if tg_op = 'UPDATE' then v_old := old.value; end if;
  perform public.log_audit('setting_change', 'setting', new.key,
    jsonb_build_object('old', v_old, 'new', new.value));
  return new;
end;
$$;
drop trigger if exists settings_audit on public.settings;
create trigger settings_audit after insert or update on public.settings
  for each row execute function public.audit_setting_change();

-- ---------------------------------------------------------------------
-- 5) RLS: تفعيلها على كل الجداول (الافتراضي = ممنوع)
-- ---------------------------------------------------------------------
alter table public.role_seed             enable row level security;
alter table public.counters              enable row level security;
alter table public.profiles              enable row level security;
alter table public.employees             enable row level security;
alter table public.employee_compensation enable row level security;
alter table public.employee_advances     enable row level security;
alter table public.employee_deductions   enable row level security;
alter table public.employee_commissions  enable row level security;
alter table public.services              enable row level security;
alter table public.service_prices        enable row level security;
alter table public.vehicles              enable row level security;
alter table public.invoices              enable row level security;
alter table public.invoice_items         enable row level security;
alter table public.expenses              enable row level security;
alter table public.settings              enable row level security;
alter table public.audit_log             enable row level security;

-- profiles: يقرأ المستخدم صفّه فقط، والمدير الجميع؛ التعديل للمدير فقط (وتحميه protect_profile)
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_manager());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- جداول يقرؤها الموظفون (مدير/كاشير) ويكتبها المدير فقط
do $$
declare t text;
begin
  foreach t in array array['employees','services','service_prices','settings','vehicles'] loop
    execute format('drop policy if exists staff_read on public.%I', t);
    execute format('create policy staff_read on public.%I for select to authenticated using (public.is_staff())', t);
    execute format('drop policy if exists manager_write on public.%I', t);
    execute format('create policy manager_write on public.%I for all to authenticated using (public.is_manager()) with check (public.is_manager())', t);
  end loop;
end $$;

-- الفواتير وتفاصيلها: قراءة للموظفين فقط، والكتابة حصراً عبر الدوال (لا سياسات كتابة)
drop policy if exists staff_read on public.invoices;
create policy staff_read on public.invoices for select to authenticated using (public.is_staff());
drop policy if exists staff_read on public.invoice_items;
create policy staff_read on public.invoice_items for select to authenticated using (public.is_staff());

-- جداول المدير فقط (الرواتب، السلف، الخصومات، العمولات، المصروفات)
do $$
declare t text;
begin
  foreach t in array array['employee_compensation','employee_advances','employee_deductions','employee_commissions','expenses'] loop
    execute format('drop policy if exists manager_all on public.%I', t);
    execute format('create policy manager_all on public.%I for all to authenticated using (public.is_manager()) with check (public.is_manager())', t);
  end loop;
end $$;

-- سجل التدقيق: المدير يقرأ فقط؛ الكتابة من الدوال/المشغّلات
drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated using (public.is_manager());

-- صلاحيات الجداول (RLS تقيّد الصفوف فوق هذه الصلاحيات)
revoke all on public.role_seed, public.counters, public.profiles, public.employees,
  public.employee_compensation, public.employee_advances, public.employee_deductions,
  public.employee_commissions, public.services, public.service_prices, public.vehicles,
  public.invoices, public.invoice_items, public.expenses, public.settings, public.audit_log
  from anon, authenticated;

grant select on public.profiles, public.invoices, public.invoice_items, public.audit_log to authenticated;
grant update (full_name, role, active) on public.profiles to authenticated;
grant select, insert, update, delete on
  public.employees, public.employee_compensation, public.employee_advances,
  public.employee_deductions, public.employee_commissions, public.services,
  public.service_prices, public.vehicles, public.expenses, public.settings to authenticated;

-- ---------------------------------------------------------------------
-- 6) بيانات افتراضية للخدمات والأسعار
--    ملاحظة: أسعار «الشامبو التحضيري» افتراضية للتجربة فقط (المرجع يقول: حسب الفئة)؛ عدّلها من الإدارة.
-- ---------------------------------------------------------------------
insert into public.services (name, kind, image, loyalty_eligible, sort_order) values
  ('غسيل عادي',        'sized', 'svc-regular',  true,  1),
  ('واكس',             'sized', 'svc-wax',      true,  2),
  ('نانو',             'sized', 'svc-nano',     true,  3),
  ('شامبو تحضيري',     'sized', 'svc-shampoo',  true,  4),
  ('تلميع داخلي',      'flat',  'svc-interior', false, 5)
on conflict (name) do nothing;

insert into public.service_prices (service_id, size_class, price)
select s.id, v.size_class, v.price
from public.services s
join (values
  ('غسيل عادي','small',20),('غسيل عادي','medium',25),('غسيل عادي','large',30),
  ('واكس','small',25),('واكس','medium',30),('واكس','large',35),
  ('نانو','small',35),('نانو','medium',40),('نانو','large',45),
  ('شامبو تحضيري','small',15),('شامبو تحضيري','medium',20),('شامبو تحضيري','large',25),
  ('تلميع داخلي','flat',250)
) as v(name, size_class, price) on v.name = s.name
on conflict (service_id, size_class) do nothing;

-- ---------------------------------------------------------------------
-- 7) دوال الفواتير (المعاملة الواحدة)
-- ---------------------------------------------------------------------
create or replace function public.invoice_payload(p_id uuid, p_dup boolean)
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'duplicate', p_dup,
    'invoice',   to_jsonb(i),
    'items',     coalesce((select jsonb_agg(to_jsonb(it) order by it.sort) from public.invoice_items it where it.invoice_id = i.id), '[]'::jsonb),
    'loyalty',   jsonb_build_object(
                   'progress', coalesce(v.loyalty_progress, 0),
                   'every',    coalesce((select (s.value #>> '{}')::int from public.settings s where s.key = 'loyalty_every'), 4))
  )
  from public.invoices i
  left join public.vehicles v on v.id = i.vehicle_id
  where i.id = p_id;
$$;

drop function if exists public.issue_invoice(uuid, text, text, text, text, uuid, text, text, jsonb, numeric, text, boolean, text);
create function public.issue_invoice(
  p_request_id      uuid,
  p_plate           text,
  p_car_type        text,
  p_size_class      text,
  p_phone           text,
  p_employee_id     uuid,
  p_payment_method  text,
  p_payment_status  text,
  p_items           jsonb,
  p_discount_amount numeric,
  p_discount_reason text,
  p_use_reward      boolean,
  p_notes           text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_role    text;
  v_plate   text;
  v_every   int;
  v_policy  text;
  v_vehicle public.vehicles%rowtype;
  v_inv     public.invoices%rowtype;
  v_emp     text;
  v_item    jsonb;
  v_svc     public.services%rowtype;
  v_orig    numeric;
  v_price   numeric;
  v_name    text;
  v_reason  text;
  v_rows    jsonb := '[]'::jsonb;
  v_i       int;
  v_idx     int := -1;
  v_sub     numeric;
  v_disc    numeric := coalesce(p_discount_amount, 0);
  v_total   numeric;
  v_no      bigint;
  v_counts  boolean;
  v_cname   text;
begin
  v_role := public.app_role();
  if v_uid is null or v_role is null then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  if p_request_id is null then
    raise exception 'معرّف الطلب مطلوب';
  end if;

  -- منع التكرار: نفس معرّف الطلب يعيد الفاتورة نفسها
  select * into v_inv from public.invoices where request_id = p_request_id;
  if found then
    return public.invoice_payload(v_inv.id, true);
  end if;

  -- التحقق من المدخلات
  v_plate := upper(regexp_replace(coalesce(p_plate, ''), '\s+', '', 'g'));
  if length(v_plate) < 1 or length(v_plate) > 20 then raise exception 'رقم اللوحة غير صحيح'; end if;
  if p_size_class is null or p_size_class not in ('small','medium','large') then raise exception 'فئة السيارة غير صحيحة'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','card','transfer') then raise exception 'طريقة الدفع غير صحيحة'; end if;
  if p_payment_status is null or p_payment_status not in ('paid','unpaid') then raise exception 'حالة الدفع غير صحيحة'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'أضف خدمة واحدة على الأقل';
  end if;
  if v_disc < 0 then raise exception 'الخصم غير صحيح'; end if;
  if v_disc > 0 then
    if v_role <> 'manager' then raise exception 'الخصم للمدير فقط' using errcode = '42501'; end if;
    if length(trim(coalesce(p_discount_reason, ''))) < 3 then raise exception 'سبب الخصم مطلوب'; end if;
  end if;

  select coalesce((select (s.value #>> '{}')::int from public.settings s where s.key = 'loyalty_every'), 4) into v_every;
  select coalesce((select s.value #>> '{}' from public.settings s where s.key = 'allow_custom_services'), 'cashier_with_reason') into v_policy;

  if p_employee_id is not null then
    select e.full_name into v_emp from public.employees e where e.id = p_employee_id and e.active;
    if not found then raise exception 'الموظف غير موجود أو غير نشط'; end if;
  end if;

  -- السيارة: إنشاء/تحديث ثم قفل الصف (يمنع احتساب الولاء مرتين عند التزامن)
  insert into public.vehicles (plate, car_type, size_class, phone)
  values (v_plate, nullif(trim(coalesce(p_car_type, '')), ''), p_size_class, nullif(trim(coalesce(p_phone, '')), ''))
  on conflict (plate) do update set
    car_type   = coalesce(excluded.car_type, public.vehicles.car_type),
    size_class = excluded.size_class,
    phone      = coalesce(excluded.phone, public.vehicles.phone),
    updated_at = now();
  select * into v_vehicle from public.vehicles where plate = v_plate for update;

  -- بناء البنود بأسعار الخادم
  for v_item in select e.value from jsonb_array_elements(p_items) as e loop
    if nullif(v_item->>'service_id', '') is not null then
      select * into v_svc from public.services where id = (v_item->>'service_id')::uuid and active;
      if not found then raise exception 'خدمة غير متاحة'; end if;
      select sp.price into v_orig from public.service_prices sp
       where sp.service_id = v_svc.id
         and sp.size_class = case when v_svc.kind = 'flat' then 'flat' else p_size_class end;
      if not found then raise exception 'لا يوجد سعر للخدمة: %', v_svc.name; end if;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object(
        'service_id', v_svc.id, 'name', v_svc.name,
        'size', case when v_svc.kind = 'flat' then null else p_size_class end,
        'orig', v_orig, 'price', v_orig, 'custom', false, 'reason', null::text,
        'eligible', v_svc.loyalty_eligible, 'free', false));
    else
      if v_policy = 'disabled' then raise exception 'الخدمات المخصصة معطّلة'; end if;
      if v_policy = 'manager_only' and v_role <> 'manager' then
        raise exception 'الخدمة المخصصة للمدير فقط' using errcode = '42501';
      end if;
      v_name   := left(trim(coalesce(v_item->>'custom_name', '')), 80);
      v_reason := left(trim(coalesce(v_item->>'custom_reason', '')), 200);
      if v_name = '' then raise exception 'اسم الخدمة المخصصة مطلوب'; end if;
      if length(v_reason) < 3 then raise exception 'سبب الخدمة المخصصة مطلوب'; end if;
      begin
        v_price := (v_item->>'custom_price')::numeric;
      exception when others then
        raise exception 'سعر الخدمة المخصصة غير صحيح';
      end;
      if v_price is null or v_price <= 0 or v_price > 100000 then raise exception 'سعر الخدمة المخصصة غير صحيح'; end if;
      v_rows := v_rows || jsonb_build_array(jsonb_build_object(
        'service_id', null::text, 'name', v_name, 'size', null::text,
        'orig', v_price, 'price', v_price, 'custom', true, 'reason', v_reason,
        'eligible', false, 'free', false));
    end if;
  end loop;

  -- الغسلة المجانية (الخامسة)
  if coalesce(p_use_reward, false) then
    if v_vehicle.loyalty_progress < v_every then raise exception 'لا توجد غسلة مجانية مستحقة لهذه السيارة'; end if;
    for v_i in 0 .. jsonb_array_length(v_rows) - 1 loop
      if (v_rows->v_i->>'eligible')::boolean and not (v_rows->v_i->>'custom')::boolean then
        v_idx := v_i; exit;
      end if;
    end loop;
    if v_idx < 0 then raise exception 'لا توجد خدمة غسيل مؤهلة للمكافأة'; end if;
    v_rows := jsonb_set(v_rows, array[v_idx::text, 'price'], '0'::jsonb);
    v_rows := jsonb_set(v_rows, array[v_idx::text, 'free'],  'true'::jsonb);
  end if;

  select coalesce(sum((e.value->>'price')::numeric), 0) into v_sub from jsonb_array_elements(v_rows) as e;
  if v_disc > v_sub then raise exception 'الخصم أكبر من الإجمالي'; end if;
  v_total := v_sub - v_disc;

  v_counts := (not coalesce(p_use_reward, false)) and p_payment_status = 'paid' and exists (
    select 1 from jsonb_array_elements(v_rows) as e
     where (e.value->>'eligible')::boolean and not (e.value->>'custom')::boolean
       and (e.value->>'price')::numeric > 0);

  select p.full_name into v_cname from public.profiles p where p.id = v_uid;

  begin
    update public.counters set value = value + 1 where name = 'invoice' returning value into v_no;
    insert into public.invoices (
      invoice_no, request_id, invoice_date, vehicle_id, plate, car_type, size_class, phone,
      employee_id, employee_name, payment_method, payment_status,
      subtotal, discount_amount, discount_reason, discount_by, total,
      reward_used, loyalty_counted, notes, created_by, created_by_name, paid_at)
    values (
      v_no, p_request_id, (now() at time zone 'Asia/Riyadh')::date, v_vehicle.id, v_plate,
      nullif(trim(coalesce(p_car_type, '')), ''), p_size_class, nullif(trim(coalesce(p_phone, '')), ''),
      p_employee_id, v_emp, p_payment_method, p_payment_status,
      v_sub, v_disc, case when v_disc > 0 then trim(p_discount_reason) end,
      case when v_disc > 0 then v_uid end, v_total,
      coalesce(p_use_reward, false), v_counts, left(nullif(trim(coalesce(p_notes, '')), ''), 500), v_uid, v_cname,
      case when p_payment_status = 'paid' then now() end)
    returning * into v_inv;
  exception when unique_violation then
    select * into v_inv from public.invoices where request_id = p_request_id;
    if found then return public.invoice_payload(v_inv.id, true); end if;
    raise;
  end;

  insert into public.invoice_items (
    invoice_id, service_id, service_name, size_class, original_price, unit_price,
    is_custom, custom_reason, is_free_reward, loyalty_eligible, added_by, sort)
  select v_inv.id, nullif(e.value->>'service_id', '')::uuid, e.value->>'name', e.value->>'size',
         (e.value->>'orig')::numeric, (e.value->>'price')::numeric,
         (e.value->>'custom')::boolean, e.value->>'reason', (e.value->>'free')::boolean,
         (e.value->>'eligible')::boolean, v_uid, e.ordinality::int
  from jsonb_array_elements(v_rows) with ordinality as e(value, ordinality);

  if coalesce(p_use_reward, false) then
    update public.vehicles set loyalty_progress = 0, updated_at = now() where id = v_vehicle.id;
    perform public.log_audit('loyalty_reward', 'invoice', v_inv.id::text,
      jsonb_build_object('invoice_no', v_no, 'plate', v_plate));
  elsif v_counts then
    update public.vehicles set loyalty_progress = least(loyalty_progress + 1, v_every), updated_at = now()
     where id = v_vehicle.id;
  end if;

  if v_disc > 0 then
    perform public.log_audit('discount', 'invoice', v_inv.id::text,
      jsonb_build_object('invoice_no', v_no, 'amount', v_disc, 'reason', trim(p_discount_reason)));
  end if;
  if exists (select 1 from jsonb_array_elements(v_rows) as e where (e.value->>'custom')::boolean) then
    perform public.log_audit('custom_service', 'invoice', v_inv.id::text,
      jsonb_build_object('invoice_no', v_no,
        'items', (select jsonb_agg(jsonb_build_object('name', e.value->>'name', 'price', e.value->'price', 'reason', e.value->>'reason'))
                  from jsonb_array_elements(v_rows) as e where (e.value->>'custom')::boolean)));
  end if;

  return public.invoice_payload(v_inv.id, false);
end;
$$;

-- تسجيل دفع فاتورة غير مدفوعة (يحتسب الولاء مرة واحدة فقط)
drop function if exists public.mark_invoice_paid(uuid, text);
create function public.mark_invoice_paid(p_invoice_id uuid, p_payment_method text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv   public.invoices%rowtype;
  v_every int;
  v_ok    boolean;
begin
  if public.app_role() is null then raise exception 'غير مصرح' using errcode = '42501'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','card','transfer') then raise exception 'طريقة الدفع غير صحيحة'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'الفاتورة غير موجودة'; end if;
  if v_inv.payment_status <> 'unpaid' then raise exception 'الفاتورة ليست غير مدفوعة'; end if;

  select coalesce((select (s.value #>> '{}')::int from public.settings s where s.key = 'loyalty_every'), 4) into v_every;
  v_ok := (not v_inv.reward_used) and (not v_inv.loyalty_counted) and exists (
    select 1 from public.invoice_items it
     where it.invoice_id = v_inv.id and it.loyalty_eligible and not it.is_custom
       and not it.is_free_reward and it.unit_price > 0);

  update public.invoices set payment_status = 'paid', payment_method = p_payment_method,
         paid_at = now(), loyalty_counted = v_ok where id = v_inv.id;
  if v_ok and v_inv.vehicle_id is not null then
    perform 1 from public.vehicles where id = v_inv.vehicle_id for update;
    update public.vehicles set loyalty_progress = least(loyalty_progress + 1, v_every), updated_at = now()
     where id = v_inv.vehicle_id;
  end if;
  return public.invoice_payload(v_inv.id, false);
end;
$$;

-- إلغاء فاتورة (للمدير فقط) مع عكس أثر الولاء
drop function if exists public.cancel_invoice(uuid, text);
create function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv   public.invoices%rowtype;
  v_every int;
begin
  if not public.is_manager() then raise exception 'إلغاء الفاتورة للمدير فقط' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'سبب الإلغاء مطلوب'; end if;
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'الفاتورة غير موجودة'; end if;
  if v_inv.payment_status = 'cancelled' then raise exception 'الفاتورة ملغاة مسبقاً'; end if;

  select coalesce((select (s.value #>> '{}')::int from public.settings s where s.key = 'loyalty_every'), 4) into v_every;
  if v_inv.vehicle_id is not null then
    perform 1 from public.vehicles where id = v_inv.vehicle_id for update;
    if v_inv.loyalty_counted then
      update public.vehicles set loyalty_progress = greatest(loyalty_progress - 1, 0), updated_at = now() where id = v_inv.vehicle_id;
    end if;
    if v_inv.reward_used then
      update public.vehicles set loyalty_progress = v_every, updated_at = now() where id = v_inv.vehicle_id;
    end if;
  end if;
  update public.invoices set payment_status = 'cancelled', loyalty_counted = false,
         cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
   where id = v_inv.id;
  perform public.log_audit('invoice_cancel', 'invoice', v_inv.id::text,
    jsonb_build_object('invoice_no', v_inv.invoice_no, 'total', v_inv.total, 'reason', trim(p_reason)));
  return public.invoice_payload(v_inv.id, false);
end;
$$;

-- ---------------------------------------------------------------------
-- 8) التقارير (للمدير فقط — تحقق صريح داخل الدالة)
-- ---------------------------------------------------------------------
-- صافي الراتب = الأساسي (بالتناسب مع أيام الفترة) + العمولة (نسبة % من مبيعات الموظف المدفوعة) + عمولات يدوية − السلف − الخصومات
drop function if exists public.payroll_report(date, date);
create function public.payroll_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_frac  numeric;
  v_rows  jsonb;
begin
  if not public.is_manager() then raise exception 'للمدير فقط' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'فترة غير صحيحة'; end if;

  -- نسبة الشهور: شهر كامل = 1 (أيام الفترة داخل كل شهر ÷ أيام ذلك الشهر)
  select coalesce(sum(s.cnt::numeric / extract(day from (s.m + interval '1 month' - interval '1 day'))), 0)
    into v_frac
    from (select date_trunc('month', d)::date as m, count(*) as cnt
            from generate_series(p_from, p_to, interval '1 day') as d group by 1) s;

  select coalesce(jsonb_agg(r order by r.employee_name), '[]'::jsonb) into v_rows from (
    select e.id as employee_id, e.full_name as employee_name, e.active,
           coalesce(c.base_salary, 0)     as base_salary,
           coalesce(c.commission_rate, 0) as commission_rate,
           round(coalesce(c.base_salary, 0) * v_frac, 2) as base_prorated,
           coalesce(sa.sales, 0) as sales,
           coalesce(sa.cars, 0)  as cars,
           round(coalesce(sa.sales, 0) * coalesce(c.commission_rate, 0) / 100, 2) as commission_auto,
           coalesce((select sum(x.amount) from public.employee_commissions x where x.employee_id = e.id and x.commission_date between p_from and p_to), 0) as commission_manual,
           coalesce((select sum(x.amount) from public.employee_advances    x where x.employee_id = e.id and x.advance_date    between p_from and p_to), 0) as advances,
           coalesce((select sum(x.amount) from public.employee_deductions  x where x.employee_id = e.id and x.deduction_date between p_from and p_to), 0) as deductions
      from public.employees e
      left join public.employee_compensation c on c.employee_id = e.id
      left join lateral (
        select sum(i.total) as sales, count(*) as cars from public.invoices i
         where i.employee_id = e.id and i.payment_status = 'paid' and i.invoice_date between p_from and p_to
      ) sa on true
     where e.active or coalesce(sa.cars, 0) > 0
  ) r;

  return jsonb_build_object('from', p_from, 'to', p_to, 'fraction', round(v_frac, 4), 'rows', (
    select coalesce(jsonb_agg(x.o order by x.o->>'employee_name'), '[]'::jsonb) from (
      select (r.value || jsonb_build_object(
               'net', round(
                 (r.value->>'base_prorated')::numeric + (r.value->>'commission_auto')::numeric + (r.value->>'commission_manual')::numeric
                 - (r.value->>'advances')::numeric - (r.value->>'deductions')::numeric, 2),
               'staff_cost', round(
                 (r.value->>'base_prorated')::numeric + (r.value->>'commission_auto')::numeric + (r.value->>'commission_manual')::numeric
                 - (r.value->>'deductions')::numeric, 2))) as o
        from jsonb_array_elements(v_rows) as r
    ) x));
end;
$$;

-- صافي الربح = المبيعات المدفوعة − المصروفات − تكلفة الموظفين (الأساسي + العمولات − الخصومات).
-- السلف لا تُحتسب تكلفة إضافية لأنها دفعة مقدّمة من الراتب. لا تسجّل الرواتب كمصروف حتى لا تتكرر.
drop function if exists public.report_summary(date, date);
create function public.report_summary(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_pay      jsonb;
  v_sales    numeric;
  v_unpaid   numeric;
  v_expenses numeric;
  v_staff    numeric;
  v_totals   jsonb;
begin
  if not public.is_manager() then raise exception 'للمدير فقط' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'فترة غير صحيحة'; end if;

  v_pay := public.payroll_report(p_from, p_to);
  select coalesce(sum(total), 0) into v_sales  from public.invoices where payment_status = 'paid'   and invoice_date between p_from and p_to;
  select coalesce(sum(total), 0) into v_unpaid from public.invoices where payment_status = 'unpaid' and invoice_date between p_from and p_to;
  select coalesce(sum(amount), 0) into v_expenses from public.expenses where expense_date between p_from and p_to;
  select coalesce(sum((r.value->>'staff_cost')::numeric), 0) into v_staff from jsonb_array_elements(v_pay->'rows') as r;

  v_totals := jsonb_build_object(
    'sales_paid', v_sales, 'unpaid', v_unpaid,
    'cars',       (select count(*) from public.invoices where payment_status <> 'cancelled' and invoice_date between p_from and p_to),
    'cars_paid',  (select count(*) from public.invoices where payment_status = 'paid' and invoice_date between p_from and p_to),
    'free_washes',(select count(*) from public.invoices where payment_status <> 'cancelled' and reward_used and invoice_date between p_from and p_to),
    'cancelled',  (select count(*) from public.invoices where payment_status = 'cancelled' and invoice_date between p_from and p_to),
    'discounts',  (select coalesce(sum(discount_amount), 0) from public.invoices where payment_status <> 'cancelled' and invoice_date between p_from and p_to),
    'expenses', v_expenses, 'staff_cost', v_staff,
    'net_profit', v_sales - v_expenses - v_staff);

  return jsonb_build_object(
    'from', p_from, 'to', p_to, 'totals', v_totals,
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('date', d.invoice_date, 'sales', d.sales, 'cars', d.cars) order by d.invoice_date), '[]'::jsonb)
               from (select invoice_date, sum(total) filter (where payment_status = 'paid') as sales, count(*) as cars
                       from public.invoices where payment_status <> 'cancelled' and invoice_date between p_from and p_to
                      group by invoice_date) d),
    'by_service', (select coalesce(jsonb_agg(jsonb_build_object('name', s.service_name, 'qty', s.qty, 'amount', s.amount) order by s.amount desc), '[]'::jsonb)
                   from (select it.service_name, count(*) as qty, sum(it.unit_price) as amount
                           from public.invoice_items it join public.invoices i on i.id = it.invoice_id
                          where i.payment_status = 'paid' and i.invoice_date between p_from and p_to
                          group by it.service_name) s),
    'by_employee', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(e.employee_name, 'بدون موظف'), 'cars', e.cars, 'sales', e.sales) order by e.sales desc), '[]'::jsonb)
                    from (select employee_name, count(*) as cars, sum(total) as sales from public.invoices
                           where payment_status = 'paid' and invoice_date between p_from and p_to group by employee_name) e),
    'by_payment', (select coalesce(jsonb_agg(jsonb_build_object('method', p.payment_method, 'amount', p.amount)), '[]'::jsonb)
                   from (select payment_method, sum(total) as amount from public.invoices
                          where payment_status = 'paid' and invoice_date between p_from and p_to group by payment_method) p),
    'expenses_by_category', (select coalesce(jsonb_agg(jsonb_build_object('category', x.category, 'amount', x.amount) order by x.amount desc), '[]'::jsonb)
                             from (select category, sum(amount) as amount from public.expenses
                                    where expense_date between p_from and p_to group by category) x),
    'payroll', v_pay);
end;
$$;

-- ---------------------------------------------------------------------
-- 9) صلاحيات تنفيذ الدوال: المستخدمون المسجلون فقط (لا anon)
-- ---------------------------------------------------------------------
revoke all on function public.app_role(), public.is_manager(), public.is_staff(),
  public.log_audit(text, text, text, jsonb), public.handle_new_user(), public.protect_profile(),
  public.audit_price_change(), public.audit_setting_change(), public.invoice_payload(uuid, boolean),
  public.issue_invoice(uuid, text, text, text, text, uuid, text, text, jsonb, numeric, text, boolean, text),
  public.mark_invoice_paid(uuid, text), public.cancel_invoice(uuid, text),
  public.payroll_report(date, date), public.report_summary(date, date)
  from public, anon, authenticated;

grant execute on function
  public.app_role(), public.is_manager(), public.is_staff(),
  public.issue_invoice(uuid, text, text, text, text, uuid, text, text, jsonb, numeric, text, boolean, text),
  public.mark_invoice_paid(uuid, text), public.cancel_invoice(uuid, text),
  public.payroll_report(date, date), public.report_summary(date, date)
  to authenticated;

-- تحديث كاش PostgREST بعد إنشاء/تعديل الدوال
notify pgrst, 'reload schema';
