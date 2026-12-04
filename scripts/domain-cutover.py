"""Prepare by default; activate only when Hostinger's DNS zone is staged."""
import argparse,json,os,subprocess,urllib.request,urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PLAN=json.loads((ROOT/'deployment/domain.json').read_text())
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--activate',action='store_true',help='Connect the custom domain, switch to root paths and trigger deployment. Coordinate the nameserver save with this action.')
parser.add_argument('--status',action='store_true',help='Read current GitHub Pages settings without changes')
parser.add_argument('--enforce-https',action='store_true',help='Enable HTTPS after GitHub has issued the certificate')
args=parser.parse_args()
if not(args.activate or args.status or args.enforce_https):
 print('Prepared domain: '+PLAN['domain'])
 print('No DNS or GitHub setting has been changed.')
 for record in PLAN['required_records']:print(record['type'],record['name'],record['value'],'TTL',record['ttl'])
 print('Stage these in Hostinger first. Activate GitHub only when ready to save Hostinger nameservers.')
 raise SystemExit(0)
credential=subprocess.run(['C:/Program Files/Git/mingw64/bin/git-credential-manager.exe','get'],input='protocol=https\nhost=github.com\nusername=Purissa\n\n',text=True,capture_output=True,env={**os.environ,'GCM_INTERACTIVE':'never'},check=True)
values=dict(line.split('=',1) for line in credential.stdout.splitlines() if '=' in line)
if not values.get('password'):raise RuntimeError('Sign into GitHub as the repository administrator first')
headers={'Authorization':'Bearer '+values['password'],'Accept':'application/vnd.github+json','User-Agent':'Purissa-domain-setup'}
base='https://api.github.com/repos/'+PLAN['repository']
def api(path,method='GET',body=None):
 request=urllib.request.Request(base+path,headers=headers,method=method,data=None if body is None else json.dumps(body).encode())
 if body is not None:request.add_header('Content-Type','application/json')
 try:
  with urllib.request.urlopen(request,timeout=30) as response:
   data=response.read();return json.loads(data) if data else {}
 except urllib.error.HTTPError as e:raise RuntimeError('GitHub '+path+' returned HTTP '+str(e.code))from None
pages=api('/pages')
if args.status:
 print(json.dumps({k:pages.get(k)for k in ['html_url','cname','https_enforced','https_certificate','build_type']},indent=2));raise SystemExit(0)
if pages.get('cname')not in [None,PLAN['domain']]:raise RuntimeError('A different custom domain is configured; refusing to overwrite it')
if args.enforce_https:
 if pages.get('cname')!=PLAN['domain']:raise RuntimeError('Activate the domain first')
 api('/pages','PUT',{'https_enforced':True});print('HTTPS enforcement enabled.');raise SystemExit(0)
variables={v['name']:v['value']for v in api('/actions/variables').get('variables',[])}
def variable(name,value):
 if value is None:
  if name in variables:api('/actions/variables/'+name,'DELETE');variables.pop(name)
 elif name in variables:api('/actions/variables/'+name,'PATCH',{'name':name,'value':value});variables[name]=value
 else:api('/actions/variables','POST',{'name':name,'value':value});variables[name]=value
before={name:variables.get(name)for name in ['VITE_BASE_PATH','PAGES_CUSTOM_DOMAIN']}
(ROOT/'.local').mkdir(exist_ok=True)
(ROOT/'.local/domain-before-switch.json').write_text(json.dumps({'cname':pages.get('cname'),'variables':before},indent=2))
try:
 variable('VITE_BASE_PATH','/')
 variable('PAGES_CUSTOM_DOMAIN',PLAN['domain'])
 api('/pages','PUT',{'cname':PLAN['domain']})
 api('/actions/workflows/pages.yml/dispatches','POST',{'ref':'main'})
except Exception:
 api('/pages','PUT',{'cname':pages.get('cname')})
 for name,value in before.items():variable(name,value)
 raise
print('GitHub domain connected and root-path deployment started. Complete the coordinated Hostinger nameserver switch, then check DNS and HTTPS.')
