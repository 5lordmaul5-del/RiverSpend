'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabase';
export default function AuthCallback(){
 const router=useRouter();const [message,setMessage]=useState('Verifica del link di accesso…');
 useEffect(()=>{let live=true;(async()=>{try{const url=new URL(window.location.href);const code=url.searchParams.get('code');if(code){const {error}=await supabase.auth.exchangeCodeForSession(code);if(error)throw error;}const {data,error}=await supabase.auth.getSession();if(error)throw error;if(!data.session)throw new Error('Link non valido o scaduto. Torna a SpaceSignals e richiedi un nuovo link.');if(live){setMessage('Accesso verificato. Apro SpaceSignals…');router.replace('/');}}catch(e){if(live)setMessage(e.message||'Errore durante l’accesso.');}})();return()=>{live=false};},[router]);
 return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#06131b',color:'#eaf6f8',padding:24}}><section style={{maxWidth:420,padding:32,border:'1px solid #285362',borderRadius:22,background:'#0a1e29',textAlign:'center'}}><div style={{fontSize:42,color:'#e8c477'}}>✦</div><h1>SpaceSignals</h1><p>{message}</p><a href="/" style={{color:'#5ee7ef'}}>Torna all’accesso</a></section></main>;
}
