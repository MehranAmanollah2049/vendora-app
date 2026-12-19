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
