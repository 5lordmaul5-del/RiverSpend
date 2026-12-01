import { spawn } from "node:child_process";
const SAFE_COMMANDS=new Set(["node --test","npm test","npm run build"]);
export function createRuntimeExecutor({cwd,timeoutMs=120000}={}){
 if(!cwd) throw new Error("cwd required");
 return async (task)=>{
  const command=task.command; if(!SAFE_COMMANDS.has(command)) return {testsPassed:false,acceptancePassed:false,failure:"command_not_allowlisted",retryable:false};
  const [bin,...args]=command.split(" "); return await new Promise(resolve=>{
   let output="",timer,settled=false; const finish=(result)=>{if(settled)return;settled=true;clearTimeout(timer);resolve(result);};
   const child=spawn(bin,args,{cwd,env:{PATH:process.env.PATH,HOME:process.env.HOME},shell:false});
   child.stdout.on("data",d=>output+=d.toString()); child.stderr.on("data",d=>output+=d.toString());
   timer=setTimeout(()=>{child.kill("SIGTERM");finish({testsPassed:false,acceptancePassed:false,failure:"timeout",retryable:true,output});},timeoutMs);
   child.on("error",e=>finish({testsPassed:false,acceptancePassed:false,failure:e.message,retryable:false,output}));
   child.on("close",code=>finish({testsPassed:code===0,acceptancePassed:code===0,failure:code===0?null:"command_failed",retryable:code!==0,exitCode:code,output}));
  });
 };
}
