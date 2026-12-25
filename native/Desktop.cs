using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Text;
using System.Windows.Forms;

public static class AerDesktop {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll", SetLastError=true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int n);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,IntPtr processId);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint threadId,ref GUIINFO info);
  [StructLayout(LayoutKind.Sequential)] struct GUIINFO {public int size,flags;public IntPtr active,focus,capture,menuOwner,moveSize,caret;public int left,top,right,bottom;}
  public static IntPtr FocusedHandle(){var foreground=GetForegroundWindow();var info=new GUIINFO();info.size=Marshal.SizeOf(typeof(GUIINFO));return GetGUIThreadInfo(GetWindowThreadProcessId(foreground,IntPtr.Zero),ref info)&&info.focus!=IntPtr.Zero?info.focus:foreground;}
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int count);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd,StringBuilder text,int count);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd,int index);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr hwnd,uint message,IntPtr count,StringBuilder text,uint flags,uint timeout,out UIntPtr result);
  static string FocusedText(){
    var handle=FocusedHandle();var name=new StringBuilder(256);GetClassName(handle,name,name.Capacity);
    // Read only standard native edit controls, never password fields or arbitrary window messages.
    if(name.ToString().IndexOf("EDIT",StringComparison.OrdinalIgnoreCase)<0||(GetWindowLong(handle,-16)&0x20)!=0)return null;
    var value=new StringBuilder(1001);UIntPtr result;
    return SendMessageTimeout(handle,0x000D,new IntPtr(value.Capacity),value,2,200,out result)!=IntPtr.Zero?value.ToString():null;
  }
  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr module, uint thread);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wp, IntPtr lp);
  [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string name);
  delegate IntPtr HookProc(int code, IntPtr wp, IntPtr lp);
  static HookProc mouseProc, keyProc;
  static long inputSequence, lastNotice, lastEscape;
  static volatile bool controlsReady;
  static object outputLock=new object();
  [StructLayout(LayoutKind.Sequential)] struct INPUT {public uint type;public INPUTUNION data;}
  [StructLayout(LayoutKind.Explicit)] struct INPUTUNION {[FieldOffset(0)] public MOUSEINPUT mouse;[FieldOffset(0)] public KEYBDINPUT key;}
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT {public int dx,dy;public uint mouseData,flags,time;public UIntPtr extra;}
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT {public ushort vk,scan;public uint flags,time;public UIntPtr extra;}
  [StructLayout(LayoutKind.Sequential)] struct MSLLHOOKSTRUCT {public int x,y;public uint mouseData,flags,time;public UIntPtr extra;}
  [StructLayout(LayoutKind.Sequential)] struct KBDLLHOOKSTRUCT {public uint vk,scan,flags,time;public UIntPtr extra;}
  public static void Emit(string text){lock(outputLock){Console.WriteLine(text);Console.Out.Flush();}}
  static void UserInput(){
    Interlocked.Increment(ref inputSequence);
    long now=DateTime.UtcNow.Ticks;
    if(now-Interlocked.Read(ref lastNotice)>1500000){Interlocked.Exchange(ref lastNotice,now);Emit("{\"event\":\"takeover\"}");}
  }
  public static void Init(){
    SetProcessDpiAwarenessContext(new IntPtr(-4));
    var ready=new ManualResetEvent(false);
    var thread=new Thread(()=>{
      mouseProc=(code,wp,lp)=>{if(code>=0){var m=(MSLLHOOKSTRUCT)Marshal.PtrToStructure(lp,typeof(MSLLHOOKSTRUCT));if((m.flags&1)==0)UserInput();}return CallNextHookEx(IntPtr.Zero,code,wp,lp);};
      keyProc=(code,wp,lp)=>{if(code>=0){var k=(KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lp,typeof(KBDLLHOOKSTRUCT));if((k.flags&0x10)==0){UserInput();if(k.vk==27 && wp.ToInt32()==0x100){long now=DateTime.UtcNow.Ticks;if(now-lastEscape<10000000)Emit("{\"event\":\"emergency\"}");lastEscape=now;}}}return CallNextHookEx(IntPtr.Zero,code,wp,lp);};
      var mh=SetWindowsHookEx(14,mouseProc,GetModuleHandle(null),0);
      var kh=SetWindowsHookEx(13,keyProc,GetModuleHandle(null),0);
      controlsReady=mh!=IntPtr.Zero && kh!=IntPtr.Zero;
      ready.Set();
      if(!controlsReady)Emit("{\"event\":\"hookError\"}");
      Application.Run();
    });thread.IsBackground=true;thread.SetApartmentState(ApartmentState.STA);thread.Start();
    if(!ready.WaitOne(3000))throw new Exception("Windows input monitoring did not start.");
  }
  public static long Sequence(){return Interlocked.Read(ref inputSequence);}
  public static object[] Displays(){var result=new List<object>();int i=0;foreach(var s in Screen.AllScreens)result.Add(new {id=i++,name=s.DeviceName,primary=s.Primary,left=s.Bounds.Left,top=s.Bounds.Top,width=s.Bounds.Width,height=s.Bounds.Height});return result.ToArray();}
  public class Frame {public string image,foregroundTitle,focusedText,focusedRole,accessibilityError;public int width,height,nativeWidth,nativeHeight,left,top;public long inputSequence;}
  public static Frame Capture(int monitor,int maxWidth=1440){
    var screens=Screen.AllScreens;if(monitor<0 || monitor>=screens.Length)throw new Exception("Selected display is no longer connected.");
    var b=screens[monitor].Bounds;int width=Math.Min(Math.Max(640,Math.Min(1440,maxWidth)),b.Width);int height=(int)Math.Round((double)b.Height*width/b.Width);
    long sequence=Sequence();
    using(var original=new Bitmap(b.Width,b.Height))using(var graphics=Graphics.FromImage(original)){
      graphics.CopyFromScreen(b.Left,b.Top,0,0,b.Size);
      using(var scaled=new Bitmap(width,height))using(var g=Graphics.FromImage(scaled))using(var stream=new MemoryStream()){
        g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;g.DrawImage(original,0,0,width,height);scaled.Save(stream,ImageFormat.Jpeg);
        var title=new StringBuilder(512);GetWindowText(GetForegroundWindow(),title,title.Capacity);
        var focusedText=FocusedText();
        return new Frame{image=Convert.ToBase64String(stream.ToArray()),foregroundTitle=title.ToString(),focusedText=focusedText,focusedRole=focusedText!=null?"ControlType.Edit":null,width=width,height=height,nativeWidth=b.Width,nativeHeight=b.Height,left=b.Left,top=b.Top,inputSequence=sequence};
      }
    }
  }
  static INPUT Mouse(int x,int y,uint flags,int data=0){
    return new INPUT{type=0,data=new INPUTUNION{mouse=new MOUSEINPUT{dx=(int)Math.Round((x-GetSystemMetrics(76))*65535.0/Math.Max(1,GetSystemMetrics(78)-1)),dy=(int)Math.Round((y-GetSystemMetrics(77))*65535.0/Math.Max(1,GetSystemMetrics(79)-1)),flags=flags|0x8000|0x4000,mouseData=unchecked((uint)data)}}};
  }
  static INPUT Key(ushort code,bool up,bool unicode=false){return new INPUT{type=1,data=new INPUTUNION{key=new KEYBDINPUT{vk=unicode?(ushort)0:code,scan=unicode?code:(ushort)0,flags=(up?2u:0u)|(unicode?4u:0u)}}};}
  static void Send(List<INPUT> inputs,long expected){
    if(!controlsReady)throw new Exception("Desktop input is unavailable because Windows input monitoring failed.");
    if(expected!=Sequence())throw new Exception("Paused because you moved the mouse or typed. Give a new request to continue.");
    uint count=SendInput((uint)inputs.Count,inputs.ToArray(),Marshal.SizeOf(typeof(INPUT)));
    if(count!=inputs.Count)throw new Exception("Windows blocked input. The target may be elevated or protected.");
  }
  public static void Pointer(string type,int x,int y,int tx,int ty,string button,int amount,long expected){
    var inputs=new List<INPUT>();inputs.Add(Mouse(x,y,1));
    uint down=button=="right"?8u:button=="middle"?32u:2u;uint up=down*2;
    if(type=="click" || type=="double_click"){int n=type=="double_click"?2:1;for(int i=0;i<n;i++){inputs.Add(Mouse(x,y,down));inputs.Add(Mouse(x,y,up));}}
    if(type=="scroll")inputs.Add(Mouse(x,y,0x800,amount*120));
    if(type=="drag"){inputs.Add(Mouse(x,y,2));for(int i=1;i<=20;i++)inputs.Add(Mouse(x+(tx-x)*i/20,y+(ty-y)*i/20,1));inputs.Add(Mouse(tx,ty,4));}
    Send(inputs,expected);
  }
  public static void Type(string text,long expected){var inputs=new List<INPUT>();foreach(char c in text){inputs.Add(Key(c,false,true));inputs.Add(Key(c,true,true));}Send(inputs,expected);}
  public static void Keys(int[] codes,long expected){var inputs=new List<INPUT>();foreach(int code in codes)inputs.Add(Key((ushort)code,false));for(int i=codes.Length-1;i>=0;i--)inputs.Add(Key((ushort)codes[i],true));Send(inputs,expected);}
}
