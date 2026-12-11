// Each retry gets a fresh timeout and repeats the same idempotent session request.
export async function sessionRequest(path,body,{fetcher=globalThis.fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms)),timeout=8000}={}){
 let last;
 for(let attempt=0;attempt<3;attempt++){
  try{const response=await fetcher(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});if(response.status<500||attempt===2)return response;last=new Error('Session temporarily unavailable')}
  catch(error){last=error;if(attempt===2)throw error}
  await sleep(500*(attempt+1));
 }
 throw last;
}
