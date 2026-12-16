import os

from dotenv import load_dotenv
from langchain.chat_models import init_chat_model

load_dotenv()


def get_llm():
    provider = os.environ["LLM_PROVIDER"]
    if provider == "fake":  # no key needed: fixed rules, only for testing the whole chain
        from agents.stand_in import StandInModel

        return StandInModel()
    model = os.environ["LLM_MODEL"]
    return init_chat_model(model, model_provider=provider, temperature=0)


if __name__ == "__main__":
    llm = get_llm()
    response = llm.invoke("Hello, Farhan Here")
    print(response.content)
