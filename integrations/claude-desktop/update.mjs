import {readFile,copyFile,mkdtemp,access} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {homedir} from "node:os";
import {createHash} from "node:crypto";

const configPath=process.argv[2]||path.join(homedir(),"Library/Application Support/Claude/claude_desktop_config.json");
const config=JSON.parse(await readFile(configPath,"utf8"));
const args=config.mcpServers?.["n5club-sales"]?.args||[];
const server=args.find(a=>path.isAbsolute(a)&&path.basename(a)==="server.mjs");
if(!server) throw Error("Existing N5 CLUB installation not found.");
const dir=path.dirname(server), env=path.join(dir,"private-access","connection.env");
if(!args.includes("--env-file="+env)) throw Error("Unexpected N5 CLUB connection path.");
const token=/^N5_CLAUDE_TOKEN=(n5claude_[A-Za-z0-9_-]{43})\s*$/m.exec(await readFile(env,"utf8"))?.[1];
if(!token) throw Error("Missing existing Sales connection.");
const src=path.dirname(fileURLToPath(import.meta.url));
const names=["creator-tools.mjs","tools.mjs","server.mjs"];
for(const file of names) await access(path.join(src,file));
const backup=await mkdtemp(path.join(dir,"before-v12-"));
for(const name of names){
  try{await copyFile(path.join(dir,name),path.join(backup,name));}
  catch(error){if(error.code!=="ENOENT") throw error;}
}
for(const name of names) await copyFile(path.join(src,name),path.join(dir,name));
console.log("Updated. Restart Claude Desktop. Installation reference:",createHash("sha256").update(token).digest("hex").slice(0,12));
console.log("Keep connection.env private. No change to your keys or permissions.");
