"""Offline only. Pipe in-memory samples to the native C decoder, never a device."""
import math, random, subprocess, sys, array
msg=b'ZCZC-WXR-RWT-006001+0015-1232359-KABC/FM -'
rng=random.Random(529)
def run(name,amp=700,noise=0,shift=0,drift=0,cut=False,gap=False):
    samples=array.array('h')
    for rep in range(3):
        samples.extend([0]*6250)
        bits=[(x>>i)&1 for x in b'\xab'*16+(msg[:21] if cut and not rep else msg) for i in range(8)]
        phi=rep*1.2
        for i in range(int(len(bits)*24*(1+drift))):
            n=int(i/(24*(1+drift)))
            phi+=2*math.pi*((3+bits[n])*12500/24+shift)/(12500*(1+drift))
            if gap and i%12500<4:continue
            val=amp*(1+0.6*math.sin(i/550))*math.sin(phi)+rng.gauss(0,noise)
            samples.append(int(val*16))
    result=subprocess.check_output([sys.argv[1]],input=samples.tobytes()).split(maxsplit=5)
    print(name,*result[:5])
    assert result[5].strip()==msg and result[4]==b'1' and int(result[2])>=2
run('clean')
run('weak',70,15)
run('noise',500,140)
run('high',shift=55,drift=.012)
run('low',shift=-55,drift=-.012)
run('truncated',cut=True)
run('missing',gap=True)

def interrupted(name,at):
    def pcm(payload):
        vals=array.array('h')
        for c in b'\xab'*16+payload:
            for j in range(8):
                tone=3+((c>>j)&1)
                vals.extend(int(9000*math.sin(2*math.pi*tone*t/24)) for t in range(24))
        return vals.tobytes()+bytes(12500)
    first=pcm(msg)
    stream=first+first+pcm(b'NNNN') if name=='NNNN' else first*3
    result=subprocess.check_output([sys.argv[1],str(at)],input=stream).split(maxsplit=5)
    print(name,*result[:5])
    assert result[5].strip()==msg and int(result[2])>=2 and result[4]==b'1'
    if name=='header': assert result[2]==b'2'
interrupted('preamble',8*192)
interrupted('header',26*192)
interrupted('NNNN',2*((16+len(msg))*192+6250)+18*192)
