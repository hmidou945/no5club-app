// Run only on the founder's existing installation. No network calls.
import {readFile,writeFile,appendFile,lstat,chmod} from "node:fs/promises";
import {createHash,randomBytes} from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";
const config=JSON.parse(await readFile(process.argv[2],"utf8"));
const args=config.mcpServers?.["n5club-sales"]?.args||[];
const server=args.find(a=>path.isAbsolute(a)&&path.basename(a)==="server.mjs");
if (!server) throw Error("No existing Sales installation.");
const env=path.join(path.dirname(server),"private-access","connection.env");
if (!args.includes("--env-file="+env) || !(await lstat(env)).isFile()) throw Error("Unexpected connection location.");
const settings=await readFile(env,"utf8");
const sales=/^N5_CLAUDE_TOKEN=(n5claude_[A-Za-z0-9_-]{43})\s*$/m.exec(settings)?.[1];
const existing=/^N5_CREATOR_TOKEN=(n5creator_[A-Za-z0-9_-]{43})\s*$/m.exec(settings)?.[1];
const definitions=settings.match(/^\s*(?:export\s+)?N5_CREATOR_TOKEN\s*=/gm)||[];
if(!sales || definitions.length!==Number(Boolean(existing))) throw Error("Check existing connection settings locally.");
const key=existing||"n5creator_"+randomBytes(32).toString("base64url");
if(process.platform!=="win32") await chmod(env,0o600);
if(!existing) await appendFile(env,"\nN5_CREATOR_TOKEN="+key+"\n");
const hash=v=>createHash("sha256").update(v).digest("hex");
const receipt={installation:hash(sales).slice(0,12),creator_key_hash:hash(key)};
const output=path.join(path.dirname(fileURLToPath(import.meta.url)),"N5-Creator-Pairing.json");
try {
  await writeFile(output,JSON.stringify(receipt,null,2)+"\n",{flag:"wx",mode:0o600});
} catch(error) {
  if(error.code!=="EEXIST" || !(await lstat(output)).isFile() || (await readFile(output,"utf8")).trim()!==JSON.stringify(receipt,null,2))
    throw Error("Extract into a new folder and try again.");
}
console.log("Send only N5-Creator-Pairing.json privately to Omid. Keep connection.env on this Mac.");
