window.annotation.listen(({x,y,text})=>{const pointer=document.getElementById('pointer');pointer.style.left=x+'px';pointer.style.top=y+'px';document.getElementById('note').textContent=text;});
