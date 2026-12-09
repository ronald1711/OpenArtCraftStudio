const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(process.argv[2],'utf8');const sandbox={exports:{}};vm.runInNewContext(src,sandbox);
const modules=sandbox.exports.modules;const api={};let fetched=[];
const config={B$:{openrouter:{videoConfig:{baseUrl:'https://openrouter.ai/api/v1/videos'}}}};
function req(id){if(id===6118)return config;if(id===8521)return {};if(id===41004)return {gx:{BAD_REQUEST:400}};if(id===43659)return {A1:(s,e)=>({error:e,status:s})};throw Error(id);}
req.d=(out,getters)=>{for(const k in getters)Object.defineProperty(out,k,{get:getters[k]});};
// Bind fetch in the module's own VM, never make a real generation call.
sandbox.Response=Response;sandbox.AbortSignal=AbortSignal;sandbox.process={env:{}};sandbox.Buffer=Buffer;
sandbox.fetch=async(url,options)=>{fetched.push({url,options});return new Response(Buffer.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]),{headers:{'content-type':'video/mp4'}});};
modules[87718]({},api,req);
(async()=>{const result=await api.F8({provider:'openrouter',requestId:'job-1~content~0',credentials:{apiKey:'test-only'}});assert(result.success);assert.equal(fetched[0].url,'https://openrouter.ai/api/v1/videos/job-1/content?index=0');assert.equal((await result.response.arrayBuffer()).byteLength,16);console.log('Gateway content adapter: binary bytes and authenticated upstream route passed');})().catch(e=>{console.error(e);process.exit(1)});
