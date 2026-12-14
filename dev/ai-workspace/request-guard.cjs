'use strict';
// Same-origin browser requests use a non-simple custom header. No CORS or
// OPTIONS preflight is allowed by the server. Proxy-rewritten Origin is not
// relied on; the browser's Fetch Metadata, when present, must be same-origin.
function validPost(headers){
 return headers['x-horror-request']==='1' &&
  /^application\/json(?:\s*;|$)/i.test(String(headers['content-type']||'')) &&
  (!headers['sec-fetch-site']||headers['sec-fetch-site']==='same-origin');
}
// v0.9.0: a video upload sends the file itself (not JSON); same custom header and same-origin rule.
function validUpload(headers){
 return headers['x-horror-request']==='1' &&
  /^application\/octet-stream(?:\s*;|$)/i.test(String(headers['content-type']||'')) &&
  (!headers['sec-fetch-site']||headers['sec-fetch-site']==='same-origin');
}
module.exports={validPost,validUpload};
