'use strict';
const assert=require('node:assert/strict'),{validPost}=require('./request-guard.cjs');
const good={'content-type':'application/json','x-horror-request':'1','sec-fetch-site':'same-origin'};
assert(validPost(good));assert(validPost({...good,origin:'http://127.0.0.1:8765'}));assert(validPost({'content-type':'application/json','x-horror-request':'1'}));
assert(!validPost({...good,'sec-fetch-site':'cross-site'}));assert(!validPost({...good,'sec-fetch-site':'same-site'}));assert(!validPost({...good,'x-horror-request':undefined}));assert(!validPost({...good,'content-type':'text/plain'}));console.log('PASS: request guard');
