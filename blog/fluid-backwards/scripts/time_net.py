"""Seconds for Poseidon on one V100: forward (two jumps), gradient of a misfit, and the full Jacobian in 74 directions.  -> results/blog/time_net.json"""
import sys, time, json; sys.path.insert(0, "poseidon"); import torch; from torch.func import jvp; from ptrain import ZWrap; from pmodel import load_poseidon
net = ZWrap(load_poseidon("cuda")).cuda().eval(); [p.requires_grad_(False) for p in net.parameters()]; torch.backends.cuda.matmul.allow_tf32 = False
def f(x): t = torch.full((len(x),), .5, device="cuda"); return net(net(x, t), t)
def timed(g, n=5):
    for _ in range(2): g()
    torch.cuda.synchronize(); t = time.time(); [g() for _ in range(n)]; torch.cuda.synchronize(); return (time.time() - t) / n
def grad(): x = torch.randn(1, 4, 128, 128, device="cuda", requires_grad=True); return torch.autograd.grad(f(x).pow(2).sum(), x)[0]
def jac():
    for b in (32, 32, 10): x = torch.zeros(b, 4, 128, 128, device="cuda"); jvp(f, (x,), (torch.randn_like(x),))
with torch.no_grad(): R = dict(forward=timed(lambda: f(torch.zeros(1, 4, 128, 128, device="cuda"))), batch64=timed(lambda: f(torch.zeros(64, 4, 128, 128, device="cuda"))), jacobian74=timed(jac, 2))
R["gradient"] = timed(grad); R["gpu"] = torch.cuda.get_device_name(0); print(R); json.dump(R, open("results/blog/time_net.json", "w"))
