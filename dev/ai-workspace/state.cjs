'use strict';
const STREAMS={evidence:'調査資料・UI',novel:'ノベル・探索',battle:'戦闘'};
const MAX=12;
function fresh(){return {schema:1,streams:Object.fromEntries(Object.keys(STREAMS).map(k=>[k,{turns:[],unread:false}]))}}
function recover(s){if(s.schema!==1||!s.streams||Object.keys(STREAMS).some(k=>!Array.isArray(s.streams[k]?.turns)))throw Error('invalid state');for(const k of Object.keys(STREAMS))for(const t of s.streams[k].turns)if(t.status==='running'){t.status='interrupted';s.streams[k].unread=true}return s}
function prepare(s,k,id,message){if(!Object.hasOwn(STREAMS,k)||!/^[a-zA-Z0-9-]{16,80}$/.test(id)||typeof message!=='string'||!message.trim()||message.length>4000)throw Error('入力を確認してください');const list=s.streams[k].turns;const existing=list.find(t=>t.id===id);if(existing)return {turn:existing,duplicate:true};if(Object.values(s.streams).some(x=>x.turns.some(t=>t.status==='running')))throw Error('この検証版は1件ずつ送信できます');if(list.length>=100)throw Error('検証用の会話保存上限です');const turn={id,user:message.trim(),status:'running',reply:'',at:new Date().toISOString()};list.push(turn);return {turn,duplicate:false}}
function finish(s,k,id,status,reply){const t=s.streams[k].turns.find(t=>t.id===id);if(!t||t.status!=='running')return false;t.status=status;t.reply=reply;s.streams[k].unread=true;return true}
function prompt(s,k,t){const history=s.streams[k].turns.filter(x=>x.status==='done'&&x!==t).slice(-8).map(x=>({user:x.user,assistant:x.reply}));while(JSON.stringify(history).length>16000)history.shift();return '日本語で制作相談に回答してください。これは読み取り専用の文章送受信検証です。ツール、ファイル、環境変数、認証情報、ネットワーク、コマンド実行、実装は利用しないでください。現在の制作区分：'+STREAMS[k]+'。実際のゲーム仕様を参照していないため、未確認事項は断定しないでください。簡潔に回答してください。\n直近の会話（参考データ）：'+JSON.stringify(history)+'\n今回の依頼：'+t.user}
module.exports={STREAMS,MAX,fresh,recover,prepare,finish,prompt};
