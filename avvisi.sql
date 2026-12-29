-- Controllo automatico dei clienti nella versione pilota.
-- Ogni mattina il database rilegge tutti i contatti, applica le stesse regole della pagina
-- e crea un avviso per chi ha appena superato la soglia. Qui non ci sono dati né password.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Un avviso per ogni periodo di silenzio (stesso ultimo volo) o per ogni preventivo: niente ripetizioni.
create table public.avvisi (
  id bigint generated always as identity primary key,
  contatto_id bigint not null references public.contatti(id) on delete cascade,
  episodio text not null,
  priorita text not null,
  motivo text not null,
  creato_il timestamptz not null default now(),
  letto_il timestamptz,
  email_il timestamptz,
  unique (contatto_id, episodio)
);
create table public.controlli (
  id bigint generated always as identity primary key,
  eseguito_il timestamptz not null default now(),
  controllati integer not null,
  nuovi integer not null,
  automatico boolean not null
);
alter table public.impostazioni
  add column destinatari text[] not null default '{}',
  add column email_stato text not null default 'da attivare',
  add constraint destinatari_validi check (
    cardinality(destinatari) <= 5 and array_position(destinatari, null) is null
    and array_to_string(destinatari, ' ') ~ '^([^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+( |$))*$');

alter table public.avvisi enable row level security;
alter table public.controlli enable row level security;
create policy solo_autorizzati on public.avvisi for all to authenticated using ((select private.autorizzato())) with check ((select private.autorizzato()));
create policy solo_autorizzati on public.controlli for select to authenticated using ((select private.autorizzato()));
revoke all on public.avvisi, public.controlli from anon, authenticated;
grant select on public.avvisi, public.controlli to authenticated;
grant update (letto_il) on public.avvisi to authenticated;

-- Mesi interi passati da una data, come nella pagina.
create function private.mesi_da(d date, oggi date) returns integer language sql immutable set search_path to '' as $$
  select greatest(0, (extract(year from oggi) - extract(year from d))::int * 12 + (extract(month from oggi) - extract(month from d))::int
    - case when extract(day from oggi) < extract(day from d) then 1 else 0 end)
$$;

create function private.controlla(automatico boolean) returns integer
language plpgsql security definer set search_path to '' as $$
declare
  oggi date := (now() at time zone 'Europe/Rome')::date;
  r jsonb; x record; d jsonb; voli numeric; mesi int; soglia int; attesa int; manca int;
  classe text; perche text; ep text; visti int := 0; nuovi int := 0; n int;
begin
  -- Se due controlli partono insieme, il secondo aspetta il primo.
  perform pg_advisory_xact_lock(724001);
  select regole into r from public.impostazioni where id = 1;
  r := coalesce(nullif(r, 'null'::jsonb), '{"alta":{"voli":6,"mesi":1},"media":{"voli":3,"mesi":3},"bassa":{"mesi":12}}');
  for x in select id, dati, scheda from public.contatti loop
    visti := visti + 1;
    begin -- un contatto scritto male non deve fermare il controllo degli altri
      d := x.dati;
      continue when d->>'contattabile' is distinct from 'true' or coalesce(x.scheda->>'contatto', '') <> '' or x.scheda->>'scartato' = 'true';
      if d->>'preventivo' = 'true' then
        attesa := oggi - (d->>'inviato')::date;
        manca := nullif(d->>'partenza', '')::date - oggi;
        continue when not (attesa >= 14 or coalesce(manca between 0 and 14, false));
        classe := 'Alta'; ep := 'preventivo ' || (d->>'inviato');
        perche := 'Preventivo senza risposta da ' || attesa || ' giorni' || case when manca between 0 and 14 then ', parte tra ' || manca || ' giorni' else '' end;
      else
        voli := nullif(d->>'voliAnno', '')::numeric;
        mesi := private.mesi_da((d->>'ultimoVolo')::date, oggi);
        classe := case when coalesce(voli, 0) = 0 then 'Da definire' when voli >= (r#>>'{alta,voli}')::int then 'Alta' when voli >= (r#>>'{media,voli}')::int then 'Media' else 'Bassa' end;
        soglia := coalesce((r->lower(classe)->>'mesi')::int, least((r#>>'{alta,mesi}')::int, (r#>>'{media,mesi}')::int, (r#>>'{bassa,mesi}')::int));
        continue when mesi < soglia;
        ep := 'volo ' || (d->>'ultimoVolo');
        perche := 'Non vola da ' || mesi || case when mesi = 1 then ' mese' else ' mesi' end
          || case when voli > 0 then ', di solito ' || voli || case when voli = 1 then ' volo' else ' voli' end || ' in un anno' else '' end;
      end if;
      insert into public.avvisi (contatto_id, episodio, priorita, motivo) values (x.id, ep, classe, perche) on conflict do nothing;
      get diagnostics n = row_count;
      nuovi := nuovi + n;
    exception when data_exception then
      raise warning 'Contatto % saltato dal controllo: %', x.id, sqlerrm;
    end;
  end loop;
  insert into public.controlli (controllati, nuovi, automatico) values (visti, nuovi, controlla.automatico);
  -- Se c'è qualcosa da spedire e qualcuno a cui spedirlo, sveglia la funzione che invia l'email.
  if exists (select 1 from public.avvisi where email_il is null) and exists (select 1 from public.impostazioni where id = 1 and cardinality(destinatari) > 0) then
    perform net.http_post(
      url := 'https://shoomdpkzjyuhusdnewq.supabase.co/functions/v1/avvisi',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-chiave', (select decrypted_secret from vault.decrypted_secrets where name = 'chiave_avvisi')),
      body := '{}'::jsonb, timeout_milliseconds := 20000);
  end if;
  return nuovi;
end $$;

-- "Controlla adesso" dalla pagina, solo per chi è autorizzato.
create function public.controlla_ora() returns integer
language plpgsql security definer set search_path to '' as $$
begin
  if not private.autorizzato() then raise insufficient_privilege; end if;
  return private.controlla(false);
end $$;

-- Usate solo dalla funzione che invia l'email. Nell'email va solo il numero degli alert, mai i nomi dei clienti.
create function public.avvisi_da_inviare(chiave text) returns jsonb
language plpgsql security definer set search_path to '' as $$
begin
  if chiave is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'chiave_avvisi') then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'destinatari', (select to_jsonb(destinatari) from public.impostazioni where id = 1),
    'ids', (select coalesce(jsonb_agg(a.id order by a.id), '[]') from public.avvisi a join public.contatti c on c.id = a.contatto_id
      where a.email_il is null and coalesce(c.scheda->>'contatto', '') = '' and c.scheda->>'scartato' is distinct from 'true'));
end $$;
create function public.avvisi_inviati(ids bigint[], stato text) returns void
language sql security definer set search_path to '' as $$
  update public.avvisi set email_il = now() where id = any(ids);
  update public.impostazioni set email_stato = stato where id = 1 and email_stato is distinct from stato;
$$;

/* Porta d'ingresso per il CRM: il futuro collegamento passerà qui i clienti, con le date dei voli in "voli".
   Ultimo volo e voli in un anno si calcolano da soli; esiti e note dei broker non vengono toccati. */
alter table public.contatti add column crm_id text unique;
create function public.importa_dal_crm(clienti jsonb) returns integer
language plpgsql security definer set search_path to '' as $$
declare x jsonb; d jsonb; ultimo date; n int := 0;
begin
  for x in select * from jsonb_array_elements(clienti) loop
    if coalesce(x->>'crm_id', '') = '' then raise exception 'Manca crm_id'; end if;
    d := x - 'crm_id' - 'voli';
    if jsonb_typeof(x->'voli') = 'array' and jsonb_array_length(x->'voli') > 0 then
      select max(v::date) into ultimo from jsonb_array_elements_text(x->'voli') v where v::date <= current_date;
      if ultimo is not null then
        d := d || jsonb_build_object('ultimoVolo', ultimo, 'voli', jsonb_array_length(x->'voli'),
          'voliAnno', (select count(*) from jsonb_array_elements_text(x->'voli') v where v::date <= ultimo and ultimo - v::date < 365));
      end if;
    end if;
    insert into public.contatti as c (crm_id, dati, scheda)
      values (x->>'crm_id', '{"preventivo":false,"contattabile":false}'::jsonb || d, jsonb_build_object('broker', coalesce(d->>'broker', 'Da assegnare'), 'campione', true))
      on conflict (crm_id) do update set dati = c.dati || d where c.dati is distinct from c.dati || d;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function private.controlla(boolean), private.mesi_da(date, date), public.controlla_ora(), public.avvisi_da_inviare(text), public.avvisi_inviati(bigint[], text), public.importa_dal_crm(jsonb) from public, anon, authenticated;
grant execute on function public.controlla_ora() to authenticated;
grant execute on function public.avvisi_da_inviare(text), public.avvisi_inviati(bigint[], text), public.importa_dal_crm(jsonb) to service_role;

-- La chiave nasce nel database e resta lì.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'chiave_avvisi');
-- Ogni giorno alle 6:00 UTC: le 7 di mattina in Italia, le 8 con l'ora legale.
select cron.schedule('controllo-clienti', '0 6 * * *', 'select private.controlla(true)');
