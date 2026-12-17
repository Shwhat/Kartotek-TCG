export const tests={
  'corrupt local saved data is protected until a successful read':async t=>{
    await t.open();
    const protectedStore=await t.eval(async()=>{
      const server=host.has,old=localStorage.getItem('toplabel:labels.json');host.has=false;
      try{
        localStorage.setItem('toplabel:labels.json','{broken');await loadSaved();
        let blocked=false;try{await host.write('labels.json',[]);}catch(e){blocked=e.message.includes('blocked');}
        const intact=localStorage.getItem('toplabel:labels.json')==='{broken';
        localStorage.setItem('toplabel:labels.json','[]');await loadSaved();await host.write('labels.json',[]);
        return blocked&&intact&&!SAVED_READ_ERRORS.has('labels.json');
      }finally{host.has=server;if(old===null)localStorage.removeItem('toplabel:labels.json');else localStorage.setItem('toplabel:labels.json',old);await loadSaved();}
    });t.ok(protectedStore);
  }
};
