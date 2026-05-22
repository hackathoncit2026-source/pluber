import { Router, type IRouter } from "express";
import healthRouter from "./health";
import publerRouter from "./publer";

const router: IRouter = Router();

router.use(healthRouter);
router.use(publerRouter);

export default router;
