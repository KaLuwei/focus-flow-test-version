"""Frame-accurate cross dissolves. At each subtitle boundary both shots are at 50%."""
def timeline(images, seconds, width=540, progress=False):
    args=['-filter_complex_threads','2']
    filters=[]
    total=sum(seconds)
    for i,(filename,duration) in enumerate(zip(images,seconds)):
        # One extra second at both ends allows overlap without changing cue times.
        args+=['-threads','1','-i',str(filename)]
        filters.append(f'[{i}:v]format=yuv444p,loop=loop=-1:size=1:start=0,trim=end_frame={(duration+2)*24},settb=1/24,setpts=N,setsar=1,fps=24[v{i}]')
    prev='v0'
    elapsed=0
    for i in range(1,len(images)):
        elapsed+=seconds[i-1]
        filters.append(f'[{prev}][v{i}]xfade=transition=fade:duration=0.75:offset={elapsed-.375},fps=24[mix{i}]')
        prev='mix'+str(i)
    if progress:
        filters.append(f'color=c=0x8ce9d0:s={width}x4:r=24:d={total}[line]')
        filters.append(f'[{prev}][line]overlay=x=\'W*(t/{total}-1)\':y=H-4:shortest=1[timed]')
        prev='timed'
    filters.append(f'[{prev}]trim=end_frame={total*24},setpts=N/(24*TB),fps=24,fade=t=in:d=0.25,fade=t=out:st={total-0.375}:d=0.375,format=yuv420p[outv]')
    return args,';'.join(filters)

