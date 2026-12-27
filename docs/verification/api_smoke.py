import urllib.request, urllib.error, json
from datetime import date
base='http://127.0.0.1:4000/api'
def call(method,path,token=None,body=None,status=200):
 headers={'Content-Type':'application/json'}
 if token: headers['Authorization']='Bearer '+token
 req=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers,method=method)
 try:
  response=urllib.request.urlopen(req)
 except urllib.error.HTTPError as error:
  response=error
 content=response.read()
 assert response.status==status,(path,response.status,content)
 return json.loads(content) if content else None
today=str(date.today())
demo=call('POST','/auth/login',body={'email':'demo@sweety.local','password':'SweetyDemo2026!'})['token']
assert call('GET','/auth/me',demo)['user']['email']=='demo@sweety.local'
other=call('POST','/auth/register',body={'name':'Synthetic Tester','email':'test@demo.invalid','password':'SyntheticPassword123!'},status=201)['token']
assert call('GET','/reports?date='+today,other)['daily']['count']==0
assert call('GET','/reports?date='+today,demo)['daily']['count']==3
r=call('POST','/readings',demo,{'date':today,'slot':'After dinner','value':132},201)['reading']
call('POST','/readings',demo,{'date':today,'slot':'After dinner','value':132},409)
call('POST','/readings',demo,{'date':today,'slot':'After dinner','value':601},400)
call('PUT','/readings/'+str(r['id']),other,{'date':today,'slot':'After dinner','value':133},404)
call('DELETE','/readings/'+str(r['id']),other,status=404)
assert call('PUT','/readings/'+str(r['id']),demo,{'date':today,'slot':'After dinner','value':133})['reading']['value']==133
range_path='/reports/range?start='+today+'&end='+today
assert call('GET',range_path,demo)['count']==4
assert 133 in [row['value'] for row in call('GET',range_path,demo)['readings']]
assert call('GET',range_path,other)['count']==0
call('GET',range_path,status=401)
call('GET','/reports/range?start=2020-02-30&end=2020-03-01',demo,status=400)
call('DELETE','/readings/'+str(r['id']),demo,status=204)
assert call('GET',range_path,demo)['count']==3
assert call('GET','/readings?page=1&limit=2',demo)['total']==6
print('PASS: real PostgreSQL synthetic registration, login, auth/me, daily report, CRUD, duplicate and value validation, cross-user update/delete/range isolation, custom-range date validation, unauthorized access, pagination.')
