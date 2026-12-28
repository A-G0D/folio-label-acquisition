"""Launch the release locally with a fresh browser profile per viewport."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
oracle = json.loads((ROOT/"data/oracle.json").read_text())


def run(browser, url, width, policy, budget):
    context = browser.new_context(viewport={"width":width,"height":844})
    page = context.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    page.goto(url)
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    expect(page.locator(".flag")).to_contain_text("17 scans")
    page.locator("summary").click()
    expect(page.locator("tbody tr")).to_have_count(20)
    fits()
    page.locator("summary").click()
    page.locator(f'[name=budget][value="{budget}"] + span').click()
    page.locator(f'.policy:has([value="{policy}"])').click()
    defer=policy=="defer"
    if defer:
        expect(page.locator("#cost")).to_contain_text(f"{budget*2} scans · {budget} manual · {budget} automatic")
    page.locator("#start").click()
    expect(page.locator("#train")).to_be_disabled()
    fits()
    for b in range(budget//4):
        expect(page.locator(".intro p")).to_contain_text(f"Batch {b+1} of {budget//4}")
        items=page.locator(".queue code").all_text_contents()
        labels=[oracle[id] for id in items]
        if defer:
            expect(page.locator(".guess")).to_have_count(0)
            expect(page.locator(".auto tr")).to_have_count(5)
            page.locator("#unsure").click()
            page.reload()
            expect(page.locator(".item b").first).to_have_text("Excluded")
            page.locator(".item").first.click()
        if b==0:
            page.keyboard.press(str((labels[0]+1)%10))
            page.reload()
            expect(page.locator(".item b").first).to_contain_text(str((labels[0]+1)%10))
            page.locator(".item").first.click()
        for i,n in enumerate(labels):
            expect(page.locator(".review .row code")).to_have_text(items[i])
            if defer and i==2:
                page.locator("#unsure").click()
            elif width<600:
                page.locator(f'[data-label="{n}"]').click()
            else:
                page.keyboard.press(str(n))
        expect(page.locator("#train")).to_be_enabled()
        page.locator("#train").click()
    expect(page.locator("#export")).to_be_visible()
    if defer:
        expect(page.locator(".accounting")).to_contain_text(f"{budget//4} unresolved")
        expect(page.locator("#deferral")).to_contain_text("89.06%")
    page.locator("select").select_option("32")
    expect(page.locator("#study")).to_contain_text("+5.84")
    page.locator("summary").first.click()
    fits()
    with tempfile.TemporaryDirectory() as directory:
        with page.expect_download() as dl:
            page.locator("#export").click()
        path=Path(directory)/"export.json"
        dl.value.save_as(path)
        receipt=json.loads(path.read_text())
        r=receipt["result"]
        assert all(oracle[t["id"]]==t["label"] for t in r["trail"] if t["label"] is not None)
        if defer:
            assert r["cost"]==dict(reviews=budget,screened=budget*2,skipped=budget//4,
                                  manualLabels=3*budget//4,automaticLabels=budget)
            ids={t["id"] for t in r["model"]["rows"]}
            assert len(ids)==96+budget*2-budget//4
            assert all((t["id"] in ids)==(i%4!=2) for i,t in enumerate(r["trail"]))
            assert all(t["id"] in ids and t["label"]==t["guess"] for t in r["automatic"])
        assert len(r["trail"])==budget and r["policy"]==policy
        assert r["before"]["correct"]==1583
        if not defer and budget in [8,16,32]:
            study=json.loads((ROOT/"study/results.json").read_text())
            record=next(a for a in study["runs"] if a["s"]==0 and a["arm"]=="clean" and a["policy"]==policy)
            assert record["trail"][:budget]==[dict(id=t["id"],guess=t["guess"],label=t["label"]) for t in r["trail"]]
            assert next(c for c in record["checkpoints"] if c["budget"]==budget)["correct"]==r["after"]["correct"]
        cmd=["node","tools/replay.mjs",str(path)]
        subprocess.run(cmd,cwd=ROOT,check=True)
        r["after"]["correct"]+=1
        path.write_text(json.dumps(receipt))
        assert subprocess.run(cmd,cwd=ROOT,capture_output=True).returncode!=0
        print(width,policy,budget,"replay and tamper checks passed")
    page.reload()
    expect(page.locator("#export")).to_be_visible()
    page.locator("#restart").click()
    page.locator("#cancel").click()
    expect(page.locator("#export")).to_be_visible()
    page.locator("#restart").click()
    page.locator("#clear").click()
    expect(page.locator("#start")).to_be_visible()
    assert not errors,errors
    assert all(r.startswith(url+"/") for r in requests),requests
    context.close()


if __name__=="__main__":
    server=subprocess.Popen(["node","server.mjs"],cwd=ROOT,env={**os.environ,"PORT":"0"},
                            stdout=subprocess.PIPE,text=True)
    try:
        url=server.stdout.readline().strip()
        assert url.startswith("http://127.0.0.1:")
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
            print("Chromium",browser.version)
            run(browser,url,1366,"margin",8)
            run(browser,url,390,"diversity",16)
            run(browser,url,360,"random",4)
            run(browser,url,1366,"defer",8)
            run(browser,url,360,"defer",8)
            browser.close()
    finally:
        server.terminate()
        server.wait()
