from modules.question_parser import split_answers

text = """
1. Artificial Intelligence is the simulation of human intelligence.

2. Machine Learning is a subset of AI.

3. Deep Learning uses neural networks.
"""

answers = split_answers(text)

for q, a in answers.items():

    print(q)

    print(a)

    print("-"*40)