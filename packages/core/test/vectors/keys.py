# Independent implementation, so the vectors do not merely repeat the TypeScript code.
# Run: python3 keys.py > keys.json
import hashlib,hmac,json,sys
P=2**256-2**32-977;N=0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
G=(0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798,0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8)
def add(a,b):
  if a is None:return b
  if b is None:return a
  if a[0]==b[0]:
    if (a[1]+b[1])%P==0:return None
    l=3*a[0]*a[0]*pow(2*a[1],-1,P)%P
  else:l=(b[1]-a[1])*pow(b[0]-a[0],-1,P)%P
  x=(l*l-a[0]-b[0])%P;return x,(l*(a[0]-x)-a[1])%P
def mul(k):
  r=None;q=G
  while k:
    if k&1:r=add(r,q)
    q=add(q,q);k>>=1
  return r
def H(k,m):return hmac.new(k,m,hashlib.sha256).digest()
def hkdf(ikm,info):return H(H(b"vextr/v1",ikm),info.encode()+b"\x01")
pk=lambda sk:mul(int.from_bytes(sk,'big'))[0].to_bytes(32,'big').hex()
def key(s,l):
  sk=hkdf(s,l);assert 0<int.from_bytes(sk,'big')<N;return {"label":l,"secretKey":sk.hex(),"publicKey":pk(sk)}
def bech32(prefix,data):
  c="qpzry9x8gf2tvdw0s3jn54khce6mua7l";n=len(data)*8;p=-n%5;v=int.from_bytes(data,'big')<<p
  words=[v>>i&31 for i in range(n+p-5,-1,-5)];r=1
  for w in [ord(x)>>5 for x in prefix]+[0]+[ord(x)&31 for x in prefix]+words+[0]*6:
    t=r>>25;r=(r&0x1ffffff)<<5^w
    for i,k in enumerate([0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3]):r^=k if t>>i&1 else 0
  return prefix+"1"+"".join(c[w] for w in words+[(r^1)>>i&31 for i in range(25,-1,-5)])
root=bytes(range(16));e="00112233445566778899aabbccddeeff";o="ffeeddccbbaa99887766554433221100";g="0123456789abcdef0123456789abcdef"
offer=key(root,"offer/"+o)
labels=["discovery/tel:+420777123456","discovery/nostr:"+"ab"*32,"discovery/qr","mailbox/"+e,"offer/"+o,"body/"+o+"/"+g,"request/"+offer["publicKey"],"report/2027-01"]
o1,o2=bytes([1])*64,bytes([2])*64
kx=H(H(b"vextr/v1",o1+o2),b"contact-circle\x01")
ck=key(kx,"key");mk=hkdf(kx,"mac");body=key(root,"body/"+o+"/"+g);req=key(root,"request/"+offer["publicKey"])
seed=hkdf(root,"circle/"+e);m=key(root,"mailbox/"+e);fs=hkdf(seed,"circle/"+m["publicKey"]);fc=key(fs,"key");fmk=hkdf(fs,"mac")
da,db=key(root,"discovery/qr"),key(bytes(16),"discovery/qr");n=lambda k:int.from_bytes(bytes.fromhex(k["secretKey"]),'big')
shared=H(b"nip44-v2",mul(n(m)*n(db)%N)[0].to_bytes(32,'big'))
h=bytes.fromhex
json.dump({"root":root.hex(),"recoveryKey":bech32("vextr",root),"evolu":hkdf(root,"evolu").hex(),"keys":[key(root,l) for l in labels],
"contactCircle":{"outputs":[o1.hex(),o2.hex()],"secret":kx.hex(),"publicKey":ck["publicKey"],"macKey":mk.hex(),
 "pointerMac":H(mk,h(offer["publicKey"])+h(body["publicKey"])+h(ck["publicKey"])+b"contact").hex(),
 "requestMac":H(mk,h(offer["publicKey"])+h(req["publicKey"])+h(ck["publicKey"])).hex()},
"readerMac":H(hkdf(h(body["secretKey"]),"request"),h(req["publicKey"])+h(offer["publicKey"])).hex(),
"friendCircle":{"seed":seed.hex(),"mailbox":m["publicKey"],"publicKey":fc["publicKey"],"macKey":fmk.hex(),
 "grant":{"from":da["publicKey"],"to":db["publicKey"],"proof":H(shared,h(da["publicKey"])+h(db["publicKey"])+b"grant").hex()}},
"discoveryHash":{"domain":"verify.example.com","output":o1.hex(),"hash":hashlib.sha256(b"featherbook/v2\nverify.example.com\n"+o1).hexdigest()}},sys.stdout,indent=2);print()
