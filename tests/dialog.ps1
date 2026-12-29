# SPDX-License-Identifier: AGPL-3.0-only
# Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
param([int]$AppPid,[string]$Target)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ProcessIdProperty,$AppPid)
$desktop = [System.Windows.Automation.AutomationElement]::RootElement
$dialog = $null
for ($i=0;$i -lt 50 -and !$dialog;$i++) {
    foreach($window in $desktop.FindAll([System.Windows.Automation.TreeScope]::Children,$condition)){
        if($window.Current.ClassName -eq '#32770' -and $window.Current.Name -in @('Сохранить новую копию','Save a new copy')){$dialog=$window;break}
    }
    if(!$dialog){Start-Sleep -Milliseconds 100}
}
if(!$dialog){throw 'Test dialog not found'}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class SaveTest {
    delegate bool Handler(IntPtr h,IntPtr param);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent,Handler cb,IntPtr p);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder b,int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h,uint msg,IntPtr n,StringBuilder b);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h,uint msg,IntPtr n,string s);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,uint msg,IntPtr n,IntPtr p);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
    public static void Run(IntPtr dlg, string target){
        IntPtr edit=IntPtr.Zero,btn=IntPtr.Zero;
        EnumChildWindows(dlg,(h,z)=>{
            var cls=new StringBuilder(100);
            GetClassName(h,cls,100);
            if(cls.ToString()=="Edit"){
                var b=new StringBuilder(500);SendMessage(h,13,(IntPtr)500,b);
                if(b.ToString().Contains("копия")||b.ToString().Contains("copy"))edit=h;
            }
            if(cls.ToString()=="Button" && GetDlgCtrlID(h)==1)btn=h;
            return true;
        },IntPtr.Zero);
        if(edit==IntPtr.Zero || btn==IntPtr.Zero)throw new Exception("Test controls missing: "+edit+" "+btn);
        SendMessage(edit,12,IntPtr.Zero,target);
        var check=new StringBuilder(500);SendMessage(edit,13,(IntPtr)500,check);
        if(check.ToString()!=target)throw new Exception("Path mismatch");
        PostMessage(btn,0xf5,IntPtr.Zero,IntPtr.Zero);
    }
}
"@
Start-Sleep -Milliseconds 250
[SaveTest]::Run([IntPtr]$dialog.Current.NativeWindowHandle,$Target)
