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
