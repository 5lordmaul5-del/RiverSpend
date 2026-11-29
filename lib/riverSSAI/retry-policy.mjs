/** Retry/terminal policy helper for queued tasks. */
export function classifyFailure(attempts,maxAttempts,error){
 if(!Number.isInteger(attempts)||!Number.isInteger(maxAttempts)||maxAttempts<1||attempts<1)throw new Error("Invalid retry state");
 const message=String(error||"failure").slice(0,300);
 return {status:attempts<maxAttempts?"queued":"failed",retry:attempts<maxAttempts,error:message};
}
export function backoffMs(attempts,{baseMs=1000,maxMs=30000}={}){
 if(!Number.isInteger(attempts)||attempts<1||!Number.isFinite(baseMs)||baseMs<0||maxMs<baseMs)throw new Error("Invalid backoff");
 return Math.min(maxMs,baseMs*2**Math.min(attempts-1,10));
}
