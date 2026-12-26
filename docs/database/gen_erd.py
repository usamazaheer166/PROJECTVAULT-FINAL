import json,re,collections,os
HERE=os.path.dirname(os.path.abspath(__file__))
d=json.load(open(os.path.join(HERE,'..','supabase','tests','runner','schema.generated.json')))
cols=collections.OrderedDict()
for c in d['columns']: cols.setdefault(c['table_name'],[]).append(c)
order=['departments','academic_sessions','profiles','teams','team_members','projects','proposal_revisions','proposal_reviews','supervisor_assignments','milestones','submissions','documents','feedback','evaluations','notifications','audit_logs']
assert set(order)==set(cols), set(cols)^set(order)
cons=collections.defaultdict(list)
for c in d['constraints']: cons[c['tbl'].replace('public.','')].append(c)
pk={t:[] for t in order}; fks=[]
for t in order:
    for c in cons[t]:
        if c['contype']=='p': pk[t]=re.findall(r'\((.*)\)',c['def'])[0].split(', ')
        if c['contype']=='f':
            m=re.match(r'FOREIGN KEY \((.*?)\) REFERENCES ([\w\.]+)\((.*?)\)(.*)',c['def'])
            fks.append((t,m.group(1),m.group(2).replace('public.',''),m.group(3),m.group(4).strip(),c['conname']))
def mt(dt):
    return {'timestamp with time zone':'timestamptz','character varying':'varchar','integer':'int','boolean':'bool','ARRAY':'text_array'}.get(dt,dt.replace(' ','_'))
L=["# ProjectVault — Database ERD & Data Dictionary","",
"> **Generated from the final schema** (all 37 migrations applied to a clean PostgreSQL via `supabase/tests/runner/introspect.mjs`). Column names, types, keys and foreign keys are the real ones. Regenerate with `node supabase/tests/runner/introspect.mjs && python3 docs/gen_erd.py` after any migration.","",
f"16 tables · 4 views · {len(fks)} foreign keys. Columns added after migration 28 are marked ⚑ (see CHANGELOG.md).","",
"## 1. Entity-relationship diagram","","```mermaid","erDiagram"]
for t in order:
    L.append(f"  {t} {{")
    for c in cols[t]:
        flag=[]
        if c['column_name'] in pk[t]: flag.append('PK')
        if any(f[0]==t and c['column_name'] in f[1].split(', ') for f in fks): flag.append('FK')
        L.append(f"    {mt(c['data_type'])} {c['column_name']} {' '.join(flag)}".rstrip())
    L.append("  }")
seen=set(); L_rel=[]
for (t,col,rt,rc,rest,name) in fks:
    if rt not in order: continue          # auth.users is outside the public schema
    key=(t,rt,col)
    if key in seen: continue
    seen.add(key)
    nullable = all(c['is_nullable']=='YES' for c in cols[t] if c['column_name'] in col.split(', '))
    L.append(f'  {rt} ||--{"o|" if nullable else "o{"} {t} : "{col.split(", ")[0] if ", " not in col else col.replace(", ","+")}"')
L+=["```","","`profiles.id → auth.users(id)` (Supabase Auth, ON DELETE CASCADE) is not drawn because `auth` is outside `public`. Composite foreign keys (e.g. `projects(team_id, department_id, academic_session_id) → teams`) force a project, its team, the department and the academic session to agree.","",
"## 2. Views (read-only, `security_invoker` — the caller's RLS applies)","",
"| View | Purpose |","|---|---|",
"| `v_project_final_marks` | Final marks per project (current, released final evaluations) — migration 028 |",
"| `v_project_overview` ⚑ | Per project: `ui_status`, weighted `progress`, `milestones_total/completed`, `next_due_date`, `is_delayed` — migration 035 |",
"| `v_project_activity` ⚑ | Role-safe activity feed (proposal revisions, reviews, submissions, feedback, evaluations) — migration 035 |",
"| `v_supervisor_load` ⚑ | Supervisors with `active_projects`, `supervision_capacity`, `designation`, `expertise` — migration 035 |","",
"## 3. Foreign keys","","| Table | Column(s) | References | On delete |","|---|---|---|---|"]
for (t,col,rt,rc,rest,name) in fks:
    od=re.search(r'ON DELETE (CASCADE|SET NULL|RESTRICT|SET DEFAULT|NO ACTION)',rest)
    L.append(f"| `{t}` | `{col}` | `{rt}({rc})` | {od.group(1) if od else 'NO ACTION'} |")
L+=["","## 4. Data dictionary",""]
newcols={'profiles':{'designation','expertise','supervision_capacity'},'evaluations':{'criteria_scores'},'milestones':{'weight_percentage'}}
for t in order:
    L.append(f"### `{t}`"+(" ⚑" if t in newcols else ""))
    L.append(f"Primary key: `{', '.join(pk[t])}`"); L.append("")
    L+=["| Column | Type | Null | Default |","|---|---|---|---|"]
    for c in cols[t]:
        df=(c['column_default'] or '').replace('|','\\|')
        mark=' ⚑' if c['column_name'] in newcols.get(t,set()) else ''
        L.append(f"| `{c['column_name']}`{mark} | {mt(c['data_type'])} | {'yes' if c['is_nullable']=='YES' else 'no'} | {('`'+df+'`') if df else ''} |")
    chk=[c for c in cons[t] if c['contype'] in('c','u')]
    if chk:
        L+=["","Unique / check constraints:",""]
        for c in chk:
            body=re.sub(r'\s+',' ',c['def'])[:300].replace('|','\\|')
            L.append(f"* `{c['conname']}` — `{body}`")
    ix=[i for i in d['indexes'] if i['tablename']==t and not i['indexname'].endswith('_pkey')]
    if ix: L+=["","Indexes: "+", ".join(f"`{i['indexname']}`" for i in ix)]
    L.append("")
open(os.path.join(HERE,'DATABASE_ERD.md'),'w').write("\n".join(L))
print(len(L),"lines; fks",len(fks))
