import numpy as np
from scipy.integrate import solve_ivp
import subprocess
import io
data = np.loadtxt(io.BytesIO(subprocess.check_output(["node_modules/.bin/tsx", "tools/rc.ts"])))
ref = solve_ivp(lambda t, y: [(5-y[0])/.001], (0,.005), [0.0], dense_output=True, rtol=1e-11, atol=1e-13)
assert ref.success
print('dt_us v_tau v_end max_error_mV reference_error_nV')
for n in [50,100,200,400]:
    _, i, v = data[data[:,0] == n].T
    t = .001*i/n
    expected = ref.sol(t)[0]
    error = max(abs(v-expected))
    diff = max(abs(expected-5*(1-np.exp(-i/n))))
    assert diff < 1e-9
    if n == 100:
        assert error < .010
    print(1000/n,v[n-1],v[-1],error*1000,diff*1e9)
