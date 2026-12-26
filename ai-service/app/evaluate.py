"""Đánh giá RAG bằng Ragas và so sánh các cặp Embedding x LLM.

python -m app.evaluate --embeddings bge-m3 phobert --llms gemini mistral
"""
import argparse
import json
from pathlib import Path

from . import config, rag_pipeline, vectorstore

DEFAULT_TESTSET = Path(__file__).resolve().parents[1] / "eval" / "testset.json"


def evaluate_rag(samples: list[dict], embedding: str, llm: str, store: str = config.DEFAULT_STORE,
                 top_k: int = config.TOP_K, judge: str = "gemini") -> dict:
    """samples: [{"question": ..., "ground_truth": ...}]"""
    from ragas import EvaluationDataset, RunConfig, evaluate
    from ragas.embeddings import LangchainEmbeddingsWrapper
    from ragas.llms import LangchainLLMWrapper
    from ragas.metrics import Faithfulness, LLMContextPrecisionWithReference, LLMContextRecall, ResponseRelevancy

    judge_llm = LangchainLLMWrapper(rag_pipeline.get_llm(judge))
    rows, latencies = [], []
    for s in samples:
        result = rag_pipeline.answer(s["question"], embedding, llm, store, top_k)
        latencies.append(result["latency_ms"])
        rows.append({"user_input": s["question"], "response": result["answer"], "reference": s["ground_truth"],
                     "retrieved_contexts": [x["content"] for x in result["sources"]]})
    scores = evaluate(
        dataset=EvaluationDataset.from_list(rows),
        metrics=[Faithfulness(), ResponseRelevancy(strictness=1), LLMContextPrecisionWithReference(),
                 LLMContextRecall()],
        llm=judge_llm,
        # embedding chấm điểm cố định để so sánh công bằng giữa các cấu hình
        embeddings=LangchainEmbeddingsWrapper(vectorstore.get_embeddings(config.DEFAULT_EMBEDDING)),
        run_config=RunConfig(max_workers=2, timeout=180),
    )
    means = scores.to_pandas().mean(numeric_only=True).dropna()
    return {"embedding": embedding, "llm": llm, "store": store, "samples": len(rows),
            "avg_latency_ms": round(sum(latencies) / len(latencies)),
            "scores": {k: round(float(v), 4) for k, v in means.items()}}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--testset", type=Path, default=DEFAULT_TESTSET)
    p.add_argument("--embeddings", nargs="+", default=[config.DEFAULT_EMBEDDING])
    p.add_argument("--llms", nargs="+", default=[config.DEFAULT_LLM])
    p.add_argument("--store", default=config.DEFAULT_STORE)
    p.add_argument("--judge", default="gemini")
    args = p.parse_args()

    import pandas as pd

    samples = json.loads(args.testset.read_text(encoding="utf-8"))
    results = []
    for emb in args.embeddings:
        vectorstore.build_index(emb, args.store)
        for llm in args.llms:
            r = evaluate_rag(samples, emb, llm, args.store, judge=args.judge)
            results.append({**{k: v for k, v in r.items() if k != "scores"}, **r["scores"]})
    table = pd.DataFrame(results)
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    table.to_csv(config.PROCESSED_DIR / "ragas_comparison.csv", index=False)
    print(table.to_string(index=False))


if __name__ == "__main__":
    main()
