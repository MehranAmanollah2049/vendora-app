import { HeadScript } from "~/components/head-script";

/** Marks `<html data-session>` before the first paint when someone is signed
 * in. The pages are static, so this is how CSS picks between the two versions
 * `ByViewer` renders (`[data-viewer]` in globals.css). `data-place` is the
 * same for a guest who picked a city (widgets/site-header/delivery-place). */
export function SessionScript() {
  return (
    <HeadScript code='if(/(^|; )csrf_token=/.test(document.cookie))document.documentElement.dataset.session="";if(/(^|; )deliver_city=/.test(document.cookie))document.documentElement.dataset.place=""' />
  );
}

/** A signed-in page asks for the profile while its HTML still loads, not
 * after its JavaScript ran: the api client takes these answers (`takeEarly`
 * in lib/api-client.ts). The home page also asks for what the stories row
 * needs: watched stories, and a poster's own (this browser last saw one), so
 * the row opens with the page (owner, 2026-12-30). Same headers as the api
 * client; a failed read is simply asked again. */
export function EarlyReads() {
  return (
    <HeadScript code='(function(){var d=document;if(!/(^|; )csrf_token=/.test(d.cookie))return;var h={Accept:"application/json","Accept-Language":d.documentElement.lang||"en"},r={},g=function(p){var f=fetch("/api/v1"+p,{headers:h,credentials:"same-origin",cache:"no-store"});f.catch(function(){});r[p]=f};g("/me");if(/^\/((fa|ar|ckb)\/?)?$/.test(location.pathname)){g("/me/stories");try{if(localStorage.getItem("vendora:poster")==="1")g("/seller/stories")}catch(e){}}window.__early={at:Date.now(),reads:r}})()' />
  );
}
