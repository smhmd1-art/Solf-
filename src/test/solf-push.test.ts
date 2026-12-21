import {describe,it,expect,vi} from "vitest";
import {createECDH,randomBytes} from "node:crypto";
import {allowedEndpoint,encryptPush,pushWorker} from "@/lib/solf-push-server";
describe("Solf push security",()=>{
 it("permits only known HTTPS push services",()=>{
  expect(allowedEndpoint("https://web.push.apple.com/test")).toBe(true);
  for(const endpoint of ["http://web.push.apple.com/test","https://web.push.apple.com.evil.test/test","https://user@web.push.apple.com/test","https://127.0.0.1/test"])expect(allowedEndpoint(endpoint)).toBe(false);
 });
 it("creates an encrypted RFC8291 record without plaintext",()=>{
  const receiver=createECDH("prime256v1");receiver.generateKeys();
  const record=encryptPush("private-notification",receiver.getPublicKey().toString("base64url"),randomBytes(16).toString("base64url"));
  expect(record[20]).toBe(65);expect(record.includes(Buffer.from("private-notification"))).toBe(false);
 });
 it("rejects arbitrary job batches before any outbound request",async()=>{
  vi.stubEnv("SOLF_PUSH_TOKEN","a".repeat(64));vi.stubEnv("SOLF_VAPID_PUBLIC","public");vi.stubEnv("SOLF_VAPID_PRIVATE","private");
  const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
  try{const result=await pushWorker(new Request("https://example.test/api/solf-push-worker",{method:"POST",body:JSON.stringify({jobs:[{endpoint:"https://example.test"}]})}));expect(result.status).toBe(400);expect(fetcher).not.toHaveBeenCalled();}
  finally{vi.unstubAllEnvs();vi.unstubAllGlobals();}
 });
});
