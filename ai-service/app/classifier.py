"""Phân loại cảm xúc phản hồi: PhoBERT tinh chỉnh (ex8_8) và LSTM baseline (ex_0516).

Dữ liệu TSV mỗi dòng: câu<TAB>nhãn (0 tiêu cực, 1 trung tính, 2 tích cực).
python -m app.classifier --model phobert --train train.tsv --dev dev.tsv --test test.tsv
"""
import argparse
import math
from functools import lru_cache
from pathlib import Path

import torch
import torch.nn as nn
from pyvi import ViTokenizer

from . import config

LABELS = ["tiêu cực", "trung tính", "tích cực"]
KINDS = ("phobert", "lstm")
BASE = "vinai/phobert-base"


class PhoBERTClassifier(nn.Module):
    def __init__(self, n_cls=3, dropout=0.1):
        super().__init__()
        from transformers import AutoModel

        self.enc = AutoModel.from_pretrained(BASE)
        self.drop = nn.Dropout(dropout)
        self.head = nn.Linear(self.enc.config.hidden_size, n_cls)

    def forward(self, input_ids, attention_mask):
        h = self.enc(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state
        return self.head(self.drop(h[:, 0]))  # token <s> đóng vai [CLS]


class LSTMClassifier(nn.Module):
    def __init__(self, vocab_size, n_cls=3, dim=100, hidden=50):
        super().__init__()
        self.emb = nn.Embedding(vocab_size, dim, padding_idx=0)
        self.lstm = nn.LSTM(dim, hidden, batch_first=True)
        self.head = nn.Linear(hidden, n_cls)

    def forward(self, input_ids, attention_mask):
        lengths = attention_mask.sum(1).clamp(min=1)
        out, _ = self.lstm(self.emb(input_ids))
        return self.head(out[torch.arange(len(out)), lengths - 1])  # bỏ qua phần padding


def segment(texts):
    return [ViTokenizer.tokenize(t) for t in texts]


def make_encoder(kind, vocab=None, max_len=96):
    if kind == "phobert":
        from transformers import AutoTokenizer

        tok = AutoTokenizer.from_pretrained(BASE)

        def encode(texts):
            enc = tok(texts, padding=True, truncation=True, max_length=max_len, return_tensors="pt")
            return enc.input_ids, enc.attention_mask
    else:
        def encode(texts):
            rows = [[vocab.get(w, 1) for w in t.lower().split()][:max_len] or [1] for t in texts]
            width = max(map(len, rows))
            ids = torch.tensor([r + [0] * (width - len(r)) for r in rows])
            return ids, (ids != 0).long()
    return encode


def predict_probs(model, encode, texts, bs=64):
    model.eval()
    with torch.no_grad():
        return torch.cat([model(*encode(texts[i:i + bs])).softmax(-1) for i in range(0, len(texts), bs)])


def read_tsv(path):
    rows = [line.rsplit("\t", 1) for line in Path(path).read_text(encoding="utf-8-sig").splitlines() if line.strip()]
    return segment([r[0] for r in rows]), [int(r[1]) for r in rows]


def checkpoint(kind):
    return config.MODEL_DIR / f"sentiment_{kind}.pt"


def train(kind, train_file, dev_file, test_file=None, epochs=None, bs=32):
    from sklearn.metrics import classification_report, f1_score

    torch.manual_seed(0)
    texts, labels = read_tsv(train_file)
    dev_x, dev_y = read_tsv(dev_file)
    vocab = None
    if kind == "lstm":
        words = sorted({w for t in texts for w in t.lower().split()})
        vocab = {w: i for i, w in enumerate(words, 2)}  # 0: padding, 1: từ lạ
        model = LSTMClassifier(len(vocab) + 2)
    else:
        model = PhoBERTClassifier()
    encode = make_encoder(kind, vocab)
    epochs = epochs or (1 if kind == "phobert" else 5)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-5 if kind == "phobert" else 2e-3, weight_decay=0.01)
    steps = epochs * math.ceil(len(texts) / bs)
    sched = torch.optim.lr_scheduler.LambdaLR(  # khởi động 10% rồi giảm tuyến tính
        opt, lambda s: min((s + 1) / (0.1 * steps), max(0.0, (steps - s) / (0.9 * steps))))
    best = -1.0
    config.MODEL_DIR.mkdir(parents=True, exist_ok=True)
    for epoch in range(epochs):
        model.train()
        order = torch.randperm(len(texts)).tolist()
        for s in range(0, len(order), bs):
            idx = order[s:s + bs]
            loss = nn.functional.cross_entropy(model(*encode([texts[i] for i in idx])),
                                               torch.tensor([labels[i] for i in idx]))
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
        score = f1_score(dev_y, predict_probs(model, encode, dev_x).argmax(-1).tolist(), average="macro")
        print(f"epoch {epoch + 1}: macro-F1 dev = {score:.4f}")
        if score > best:
            best = score
            torch.save({"state": model.state_dict(), "vocab": vocab}, checkpoint(kind))
    if test_file:
        model.load_state_dict(torch.load(checkpoint(kind), weights_only=True)["state"])
        x, y = read_tsv(test_file)
        pred = predict_probs(model, encode, x).argmax(-1).tolist()
        print(classification_report(y, pred, labels=[0, 1, 2], target_names=LABELS, digits=3, zero_division=0))
    load.cache_clear()
    return best


@lru_cache(maxsize=2)
def load(kind):
    if kind not in KINDS:
        raise config.ServiceError(f"Mô hình không hỗ trợ: {kind}. Chọn: {list(KINDS)}")
    if not checkpoint(kind).exists():
        raise config.ServiceError(f"Chưa huấn luyện mô hình '{kind}' (python -m app.classifier)", 503)
    data = torch.load(checkpoint(kind), weights_only=True)
    model = PhoBERTClassifier() if kind == "phobert" else LSTMClassifier(len(data["vocab"]) + 2)
    model.load_state_dict(data["state"])
    return model, make_encoder(kind, data["vocab"])


def classify(texts, kind="phobert"):
    model, encode = load(kind)
    probs = predict_probs(model, encode, segment(texts))
    return [{"text": t, "label": LABELS[int(p.argmax())], "score": round(float(p.max()), 4)}
            for t, p in zip(texts, probs)]


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--model", choices=KINDS, default="phobert")
    p.add_argument("--train", required=True)
    p.add_argument("--dev", required=True)
    p.add_argument("--test")
    p.add_argument("--epochs", type=int)
    a = p.parse_args()
    train(a.model, a.train, a.dev, a.test, a.epochs)
