import torch
import torch.nn.functional as F

from training.cpt import chunked_lm_loss, parse_mix


def test_chunked_loss_matches_full():
    torch.manual_seed(0)
    h = torch.randn(2, 37, 16, requires_grad=True)
    w = torch.randn(101, 16, requires_grad=True)
    y = torch.randint(0, 101, (2, 37))
    ref = F.cross_entropy((h[:, :-1] @ w.t()).reshape(-1, 101), y[:, 1:].reshape(-1))
    got = chunked_lm_loss(h, w, y, chunk=10)
    assert torch.allclose(ref, got, atol=1e-5)
    g_ref = torch.autograd.grad(ref, (h, w))
    g_got = torch.autograd.grad(chunked_lm_loss(h, w, y, chunk=10), (h, w))
    for a, b in zip(g_ref, g_got):
        assert torch.allclose(a, b, atol=1e-5)


def test_parse_mix_normalizes():
    m = parse_mix("native=3,translit=1")
    assert abs(m["native"] - 0.75) < 1e-9 and abs(sum(m.values()) - 1) < 1e-9


def test_mix_sampler_epoch_counts():
    import numpy as np

    from trackb.train import MixSampler

    translit = np.array([5, 6, 0, 7, 0, 8, 9, 9, 0], dtype=np.uint16)
    native = np.array([1, 0, 2, 3, 0], dtype=np.uint16)
    s = MixSampler(native, translit, 2.0, seed=0)
    out = np.concatenate([s.take(7) for _ in range(6)])[:38]  # exactly two epochs of 19 tokens
    c = np.bincount(out, minlength=10)
    assert c[1] == c[2] == c[3] == 4  # native docs twice per epoch
    assert c[5] == c[6] == c[7] == c[8] == 2 and c[9] == 4
    assert out.dtype == np.int64
