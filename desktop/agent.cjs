const {validateAction}=require('./actions.cjs');
const {setTimeout:delay}=require('node:timers/promises');
class Agent {
  constructor({bridge,provider,emit,review,annotate,settings}) {Object.assign(this,{bridge,provider,emit,review,annotate,settings});this.run=null;}
  stop(reason='Stopped by you') {
    const run=this.run;
    if(run){run.controller.abort();this.run=null;this.bridge.stop();this.emit({type:'state',state:'stopped',message:reason});}
  }
  async execute(task) {
    if(typeof task!=='string'||!task.trim()||task.length>8000) throw new Error('Enter a task between 1 and 8000 characters.');
    this.stop('Changed direction');
    const run={controller:new AbortController(),history:[]};this.run=run;
    const signal=run.controller.signal;
    const check=()=>{signal.throwIfAborted();if(this.run!==run)throw new Error('Task superseded');};
    try {
      this.emit({type:'task',task});
      for(let step=0;step<60;step++){
        check();this.emit({type:'state',state:'observing',message:'Looking at your screen'});
        const started=Date.now();const frame=await this.bridge.request({op:'capture',monitor:this.settings().monitor,maxWidth:this.settings().provider==='local'?1024:1440});check();
        this.emit({type:'frame',image:frame.image,width:frame.width,height:frame.height});
        this.emit({type:'state',state:'thinking',message:'Choosing the next step'});
        const result=await this.provider.next({task,frame,history:run.history,signal});check();
        if(result.message){this.emit({type:'reply',text:result.message});this.emit({type:'state',state:'done',message:'Ready for your next request'});return {ok:true,message:result.message};}
        const action=validateAction(result.action,frame);
        if(result.action.requiresReview!==false){
          this.emit({type:'state',state:'review',message:'Review this action'});
          if(!await this.review(result.action,signal))throw new Error('Action not approved');
          check();
          // Review involves human input: re-observe instead of executing stale coordinates.
          run.history.push({summary:action.summary,reviewed:true,instruction:'User approved this specific action. Re-observe and perform it only if the target is unchanged.'});
          const refreshed=await this.bridge.request({op:'capture',monitor:this.settings().monitor,maxWidth:this.settings().provider==='local'?1024:1440});check();
          const recheck=await this.provider.next({task:task+'\nThe user approved this exact pending action: '+JSON.stringify(result.action)+'. Re-identify its target in the current screen. Do not broaden the approval.',frame:refreshed,history:run.history,signal});check();
          if(!recheck.action || recheck.action.type!==result.action.type || recheck.action.text!==result.action.text || JSON.stringify(recheck.action.keys)!==JSON.stringify(result.action.keys))throw new Error('Action changed after review. Please issue the request again.');
          await this.perform(validateAction(recheck.action,refreshed),refreshed,signal);
        } else await this.perform(action,frame,signal);
        check();run.history.push({type:action.type,summary:action.summary,text:action.text,keys:action.keys});
        this.emit({type:'action',summary:action.summary||action.type,elapsed:Date.now()-started});
        await delay(this.settings().speed==='deliberate'?700:250,undefined,{signal});
      }
      throw new Error('Paused after 60 steps. Give a follow-up request to continue.');
    } catch(error){
      if(signal.aborted)return {ok:false,message:'Task stopped. No further actions will run.'};
      this.emit({type:'state',state:'error',message:error.message});return {ok:false,message:error.message};
    } finally {if(this.run===run)this.run=null;}
  }
  async perform(action,frame,signal){
    signal.throwIfAborted();this.emit({type:'state',state:'acting',message:action.summary||action.type});
    if(action.type==='wait')await delay(action.ms,undefined,{signal});
    else if(action.type==='annotate')this.annotate(action);
    else await this.bridge.request({op:'action',action,inputSequence:frame.inputSequence});
    signal.throwIfAborted();
  }
}
module.exports={Agent};
