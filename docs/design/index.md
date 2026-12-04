# Design docs

- [Creature resting poses](creature-rest.md): creatures rest like their real animal (cling, lie, hang) and switch between resting and roaming.
- [Model pipeline reliability](model-pipeline.md): why the judge verdict depends on the draw, what is fixed, and the open plan ([epic lifeboard#15](https://github.com/BlakeCrowther/lifeboard/issues/15)).
- [Cloud model pipeline](cloud-pipeline.md): feasibility spike for running the weekly model pipeline in a cloud session VM instead of the owner's Mac.
- [Board store and model storage](model-storage.md): each board keeps its models, data and preferences in its board store (today the artifact), apart from code, so code updates never wipe them and models ship without a git merge.
- [Plugin and git tiers](plugin-and-git-tiers.md): a settings-only plugin tier and a git tier where each user owns a private copy; Claude merges upstream releases on request, and make-it-mine moves a user from one to the other.
- [Ecosystem stakes](ecosystem-stakes.md): residents that get hungry and move on, Growth that can be lost, pushes that foul the water, and a dusk warning, so open tasks pull you back.
- [UI components](ui-components.md): whether to move the page to React with Radix or shadcn/ui, and a stepwise path.
- [Themes](themes.md): composable themes a board picks at setup or has Claude make; file format, build phases, a verification walk and guidance for custom themes.
