import {render,screen,fireEvent,waitFor} from '@testing-library/react'
import {beforeEach,test,expect,vi} from 'vitest'
import {DuoChatRoom} from '@/components/DuoChatRoom'
import type {DuoChat} from '@/lib/duo'
const {submit}=vi.hoisted(()=>({submit:vi.fn(async (_:Record<string,unknown>)=>({error:null as null|string}))}))
vi.mock('@/lib/duo-supabase',()=>{const c={on:()=>c,subscribe:()=>c,send:vi.fn()};const s={select:()=>s,eq:()=>s,order:()=>s,limit:async()=>({data:[]}),maybeSingle:async()=>({data:null}),insert:submit};return {supabase:{from:()=>s,channel:()=>c,removeChannel:vi.fn()}}})
vi.mock('@/lib/duo-sound',()=>({playTick:vi.fn(),isMuted:()=>false,playWin:vi.fn(),setMuted:vi.fn(),playPaper:vi.fn()}))
beforeEach(()=>submit.mockClear())
const b=(name:string)=>screen.getByRole("button",{name})
function open(){render(<DuoChatRoom initialChat={{id:'test',user_one:'a',user_two:'b',ended_at:null,lat_one:null,lng_one:null,lat_two:null,lng_two:null} as DuoChat} userId="a" onNext={async()=>{}} onExit={()=>{}}/>);return screen.getByRole("textbox") as HTMLInputElement}
test('preserves draft while suggesting a conversation starter',()=>{const f=open();fireEvent.change(f,{target:{value:'مسودتي'}});fireEvent.click(b('افتح سالفة'));expect(f.value).toBe('مسودتي');expect(b('أضف')).toBeEnabled()})
test('never silently truncates a letter',()=>{const f=open();fireEvent.change(f,{target:{value:'ع'.repeat(1000)}});fireEvent.click(b('إرسال كظرف بريدي'));expect(f.maxLength).toBe(988);expect(f.value).toHaveLength(1000);expect(b('إرسال')).toBeDisabled();expect(submit).not.toHaveBeenCalled()})
test('restores letter mode and draft on failed send',async()=>{const f=open();submit.mockResolvedValueOnce({error:'offline'});fireEvent.click(b('إرسال كظرف بريدي'));fireEvent.change(f,{target:{value:'تجربة'}});fireEvent.click(b('إرسال'));await waitFor(()=>expect(f.value).toBe('تجربة'));expect(b('إرسال كظرف بريدي')).toHaveAttribute('aria-pressed','true')})
