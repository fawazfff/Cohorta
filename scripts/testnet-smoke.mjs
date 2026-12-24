import { Keypair, Asset, BASE_FEE, Horizon, Networks, Operation, TransactionBuilder, Address, rpc } from '@stellar/stellar-sdk';
import { AssembledTransaction, Client, NULL_ACCOUNT } from '@stellar/stellar-sdk/contract';
import fs from 'node:fs'; import crypto from 'node:crypto';
const RPC='https://soroban-testnet.stellar.org', HOR='https://horizon-testnet.stellar.org', NET=Networks.TESTNET;
const horizon=new Horizon.Server(HOR);
const result={started:new Date().toISOString(),txs:{},wallets:{}};
const save=()=>fs.writeFileSync('/tmp/smoke-result.json',JSON.stringify(result,null,2));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function signer(kp){return{address:kp.publicKey(),
 signTransaction:async(xdr)=>{const tx=TransactionBuilder.fromXDR(xdr,NET);tx.sign(kp);return{signedTxXdr:tx.toXDR(),signerAddress:kp.publicKey()};},
 signAuthEntry:async(entry)=>{const {authorizeEntry}=await import('@stellar/stellar-sdk');const signed=await authorizeEntry(entry,kp,Math.floor(Date.now()/1000)+300,NET);return{signedAuthEntry:signed.toXDR('base64'),signerAddress:kp.publicKey()};}};}
async function friendbot(kp){const r=await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);if(!r.ok)throw new Error('friendbot '+r.status);await r.json();}
async function classic(kp,ops,label){const acc=await horizon.loadAccount(kp.publicKey());let b=new TransactionBuilder(acc,{fee:String(Number(BASE_FEE)*10),networkPassphrase:NET});for(const op of ops)b=b.addOperation(op);const tx=b.setTimeout(180).build();tx.sign(kp);let res;for(let i=0;;i++){try{res=await horizon.submitTransaction(tx);break;}catch(e){if(i>=4||e.response)throw e;console.log('retry submit',label,e.message);await sleep(4000);}}result.txs[label]=res.hash;save();console.log(label,res.hash);return res.hash;}
async function invoke(contractId,kp,method,args,label){const client=await Client.from({contractId,rpcUrl:RPC,networkPassphrase:NET,publicKey:kp.publicKey(),signTransaction:signer(kp)});const tx=await Client.invoke(client,method,args);const sent=await tx.signAndSend();const hash=sent.getTransactionResponse?.txHash||sent.sendTransactionResponse?.hash;result.txs[label]=hash;save();console.log(label,hash,JSON.stringify(sent.result,(k,v)=>typeof v==='bigint'?v.toString():v));return sent;}
async function balance(pub,asset){const acc=await horizon.loadAccount(pub);const b=acc.balances.find(x=>x.asset_code===asset.code&&x.asset_issuer===asset.issuer);return b?b.balance:'0';}
const names=['A_admin_winner','B_winner','C_forfeits','D_zero_vote_refund','issuer'];
const kps={};for(const n of names){kps[n]=Keypair.random();result.wallets[n]=kps[n].publicKey();}
save();console.log(result.wallets);
for(const n of names){await friendbot(kps[n]);console.log('funded',n);}
const asset=new Asset('COHORTA',kps.issuer.publicKey());result.asset={code:'COHORTA',issuer:kps.issuer.publicKey(),sac:asset.contractId(NET)};save();
// trustlines + issue 10 each
for(const n of names.slice(0,4))await classic(kps[n],[Operation.changeTrust({asset})],'trustline_'+n);
await classic(kps.issuer,names.slice(0,4).map(n=>Operation.payment({destination:kps[n].publicKey(),asset,amount:'10'})),'issue_10_each');
// deploy SAC
try{const t=await AssembledTransaction.buildWithOp(Operation.createStellarAssetContract({asset}),{contractId:NULL_ACCOUNT,method:'create_stellar_asset_contract',args:[],parseResultXdr:()=>null,address:kps.issuer.publicKey(),rpcUrl:RPC,networkPassphrase:NET,publicKey:kps.issuer.publicKey(),signTransaction:signer(kps.issuer),timeoutInSeconds:120});const sent=await t.signAndSend();result.txs.deploy_sac=sent.getTransactionResponse?.txHash||sent.sendTransactionResponse?.hash;console.log('deploy_sac',result.txs.deploy_sac);}catch(e){console.log('SAC deploy note:',e.message);result.sac_note=e.message;}
save();
// upload wasm if needed
const wasm=fs.readFileSync('/home/hatch/workspace/cohorta-improve/public/wasm/cohorta_escrow.wasm');
const wasmHash=crypto.createHash('sha256').update(wasm).digest('hex');result.wasmHash=wasmHash;
const server=new rpc.Server(RPC);let uploaded=true;try{await server.getContractWasmByHash(wasmHash);}catch{uploaded=false;}
if(!uploaded){const up=await AssembledTransaction.buildWithOp(Operation.uploadContractWasm({wasm}),{contractId:NULL_ACCOUNT,method:'upload_contract_wasm',args:[],parseResultXdr:()=>null,address:kps.A_admin_winner.publicKey(),rpcUrl:RPC,networkPassphrase:NET,publicKey:kps.A_admin_winner.publicKey(),signTransaction:signer(kps.A_admin_winner),timeoutInSeconds:120});const sent=await up.signAndSend();result.txs.upload_wasm=sent.getTransactionResponse?.txHash||sent.sendTransactionResponse?.hash;console.log('upload_wasm',result.txs.upload_wasm);}
const deadline=Math.floor(Date.now()/1000)+300, review=180;
result.deadline=new Date(deadline*1000).toISOString();result.reviewPeriodSecs=review;
const dep=await Client.deploy({admin:new Address(kps.A_admin_winner.publicKey()),token_address:new Address(asset.contractId(NET)),deposit_amount:20000000n,deadline:BigInt(deadline),review_period_secs:BigInt(review),min_participants:2,max_participants:4},{wasmHash,address:kps.A_admin_winner.publicKey(),salt:crypto.randomBytes(32),rpcUrl:RPC,networkPassphrase:NET,publicKey:kps.A_admin_winner.publicKey(),signTransaction:signer(kps.A_admin_winner),timeoutInSeconds:120});
const sentDep=await dep.signAndSend();const contractId=sentDep.result.options.contractId;result.contractId=contractId;result.txs.deploy_escrow=sentDep.getTransactionResponse?.txHash||sentDep.sendTransactionResponse?.hash;save();console.log('escrow',contractId,result.txs.deploy_escrow);
await invoke(contractId,kps.A_admin_winner,'register_members',{admin:new Address(kps.A_admin_winner.publicKey()),members:names.slice(0,4).map(n=>new Address(kps[n].publicKey()))},'register_members');
for(const n of names.slice(0,4))await invoke(contractId,kps[n],'deposit',{participant:new Address(kps[n].publicKey())},'deposit_'+n);
for(const n of ['A_admin_winner','B_winner','D_zero_vote_refund']){const h=crypto.createHash('sha256').update('cohorta-smoke-evidence-'+n).digest();await invoke(contractId,kps[n],'submit_completion',{participant:new Address(kps[n].publicKey()),round:1,evidence_hash:new Uint8Array(h)},'submit_'+n);}
result.balances_before_settle={};for(const n of names.slice(0,4))result.balances_before_settle[n]=await balance(kps[n].publicKey(),asset);save();console.log('balances_before',result.balances_before_settle);
let wait=deadline*1000-Date.now()+8000;console.log('waiting for deadline ms',wait);await sleep(Math.max(0,wait));
// votes: A approved by B,C ; B approved by A,C ; D gets zero votes
await invoke(contractId,kps.B_winner,'vote_completion',{reviewer:new Address(kps.B_winner.publicKey()),participant:new Address(kps.A_admin_winner.publicKey()),approved:true},'vote_B_for_A');
await invoke(contractId,kps.C_forfeits,'vote_completion',{reviewer:new Address(kps.C_forfeits.publicKey()),participant:new Address(kps.A_admin_winner.publicKey()),approved:true},'vote_C_for_A');
await invoke(contractId,kps.A_admin_winner,'vote_completion',{reviewer:new Address(kps.A_admin_winner.publicKey()),participant:new Address(kps.B_winner.publicKey()),approved:true},'vote_A_for_B');
await invoke(contractId,kps.C_forfeits,'vote_completion',{reviewer:new Address(kps.C_forfeits.publicKey()),participant:new Address(kps.B_winner.publicKey()),approved:true},'vote_C_for_B');
wait=(deadline+review)*1000-Date.now()+8000;console.log('waiting for review end ms',wait);await sleep(Math.max(0,wait));
await invoke(contractId,kps.A_admin_winner,'settle',{},'settle');
result.balances_after={};for(const n of names.slice(0,4))result.balances_after[n]=await balance(kps[n].publicKey(),asset);
result.finished=new Date().toISOString();save();console.log('RESULT',JSON.stringify(result,null,2));
