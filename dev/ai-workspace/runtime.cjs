'use strict';
function runtime(env,uid){
 if(env.HORROR_RUNTIME==='vps'){
  if(!Number.isInteger(uid)||uid===0)throw Error('VPS requires non-root user');
  const origin=env.HORROR_VPS_ORIGIN||'';
  if(!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net$/.test(origin))throw Error('Private Tailscale HTTPS origin required');
  return {origin,vps:true};
 }
 if(env.CODESPACES!=='true'||!/^[a-z0-9-]+$/.test(env.CODESPACE_NAME||''))throw Error('Private Codespace required');
 const domain=env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN||'app.github.dev';
 if(!/^[a-z0-9.-]+$/.test(domain))throw Error('invalid forwarding domain');
 return {origin:'https://'+env.CODESPACE_NAME+'-8765.'+domain,vps:false};
}
module.exports={runtime};
