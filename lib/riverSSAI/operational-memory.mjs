/** PostgreSQL-backed RiverSSAI operational memory and task handoff helpers. */
const textBound=(v,max=4000)=>{if(typeof v!=="string"||!v.trim()||v.length>max)throw new Error("Invalid text");return v.trim();};
export async function saveOperationalMemory(db,{scope="global",taskId=null,agentId=null,kind="observation",title,content,tags=[],importance=3}={}){
  textBound(scope,200);textBound(kind,60);textBound(title,300);textBound(content,8000);
  if(!Array.isArray(tags)||tags.length>20||tags.some(t=>typeof t!=="string"||t.length>80))throw new Error("Invalid tags");
  if(!Number.isInteger(importance)||importance<1||importance>5)throw new Error("Invalid importance");
  const q=await db.query("INSERT INTO river_ssai_operational_memory(scope,task_id,agent_id,kind,title,content,tags,importance) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,scope,task_id,agent_id,kind,title,content,tags,importance,status,created_at",[scope,taskId,agentId,kind,title.trim(),content.trim(),tags,importance]);
  return q.rows[0];
}
export async function recallOperationalMemory(db,{scope="global",taskId=null,query=null,limit=10}={}){
  textBound(scope,200);if(!Number.isInteger(limit)||limit<1||limit>50)throw new Error("Invalid limit");
  const params=[scope,taskId,query,limit];
  const q=await db.query("SELECT id,scope,task_id,agent_id,kind,title,content,tags,importance,status,created_at FROM river_ssai_operational_memory WHERE scope=$1 AND status='active' AND ($2::text IS NULL OR task_id=$2) AND ($3::text IS NULL OR title ILIKE '%'||$3||'%' OR content ILIKE '%'||$3||'%' OR $3=ANY(tags)) ORDER BY importance DESC, updated_at DESC LIMIT $4",params);
  return q.rows;
}
export async function enqueueTask(db,{id,parentId=null,agentId=null,taskType,payload={},maxAttempts=3}={}){
  textBound(id,200);textBound(taskType,80);if(!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>5)throw new Error("Invalid retry cap");
  if(payload===null||typeof payload!=="object"||Array.isArray(payload))throw new Error("Invalid payload");
  const q=await db.query("INSERT INTO river_ssai_task_queue(id,parent_id,agent_id,task_type,payload,max_attempts) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[id,parentId,agentId,taskType,payload,maxAttempts]);return q.rows[0];
}
export async function recoverExpiredTasks(db){
  const q=await db.query("UPDATE river_ssai_task_queue SET status=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'queued' END, result=COALESCE(result,'{}'::jsonb)||jsonb_build_object('recovered',true,'reason','worker lease expired'),available_at=NOW(),lease_until=NULL,updated_at=NOW() WHERE status='running' AND lease_until IS NOT NULL AND lease_until<=NOW() RETURNING id,status");
  return q.rows;
}
export async function claimNextTask(db,{leaseMs=120000}={}){
  if(!Number.isInteger(leaseMs)||leaseMs<10000||leaseMs>600000)throw new Error("Invalid lease duration");
  await recoverExpiredTasks(db);
  const q=await db.query("UPDATE river_ssai_task_queue SET status='running',attempts=attempts+1,lease_until=NOW()+($1 * INTERVAL '1 millisecond'),updated_at=NOW() WHERE id=(SELECT id FROM river_ssai_task_queue WHERE status='queued' AND attempts<max_attempts AND available_at<=NOW() ORDER BY available_at,created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *",[leaseMs]);
  return q.rows[0]||null;
}
export async function finishTask(db,{id,status,result=null,delayMs=0}={}){
  textBound(id,200);if(!["completed","failed","cancelled","queued"].includes(status))throw new Error("Invalid task status");
  if(!Number.isInteger(delayMs)||delayMs<0||delayMs>3600000)throw new Error("Invalid retry delay");
  const q=await db.query("UPDATE river_ssai_task_queue SET status=$2,result=$3,available_at=CASE WHEN $2='queued' THEN NOW()+($4 * INTERVAL '1 millisecond') ELSE available_at END,lease_until=NULL,updated_at=NOW() WHERE id=$1 AND status='running' RETURNING *",[id,status,result,delayMs]);if(!q.rows[0])throw new Error("Task not running or unknown");return q.rows[0];
}
